import {
  BadgeType,
  NotificationChannel,
  NotificationType,
  PaymentProvider,
  Prisma,
  TransactionStatus,
} from "@prisma/client";
import { prisma } from "@sususync/db";
import { checkAndTriggerPayout } from "./payouts";
import { markPayoutFailed, markPayoutSuccess } from "./payouts";

const amlThreshold = new Prisma.Decimal(5000);

type WebhookPayload = {
  eventType: string;
  reference: string;
  success: boolean;
  amountPesewas?: number;
};

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

async function applyScoreAndBadges(
  tx: Prisma.TransactionClient,
  userId: string,
  cycleId: string,
): Promise<void> {
  const latestTx = await tx.transaction.findFirst({
    where: { cycleId, payerId: userId, status: TransactionStatus.success },
    include: { cycle: true },
    orderBy: { createdAt: "desc" },
  });
  if (!latestTx || !latestTx.paidAt) return;

  const isLate = latestTx.paidAt.getTime() > latestTx.cycle.dueDate.getTime();

  await tx.user.update({
    where: { id: userId },
    data: { reliabilityScore: { increment: isLate ? -10 : 5 } },
  });

  const recentPaid = await tx.transaction.findMany({
    where: { payerId: userId, status: TransactionStatus.success },
    include: { cycle: true },
    orderBy: { paidAt: "desc" },
    take: 3,
  });

  const hasEarlyBird =
    recentPaid.length === 3 &&
    recentPaid.every((item) => {
      if (!item.paidAt) return false;
      return item.paidAt.getTime() <= addDays(item.cycle.dueDate, -1).getTime();
    });

  if (hasEarlyBird) {
    await tx.userBadge.upsert({
      where: { userId_badgeType: { userId, badgeType: BadgeType.early_bird } },
      create: { userId, badgeType: BadgeType.early_bird },
      update: {},
    });
  }

  const successfulPayments = await tx.transaction.count({
    where: { payerId: userId, status: TransactionStatus.success },
  });
  if (successfulPayments >= 12) {
    await tx.userBadge.upsert({
      where: { userId_badgeType: { userId, badgeType: BadgeType.susu_saver } },
      create: { userId, badgeType: BadgeType.susu_saver },
      update: {},
    });
  }
}

export async function processChargeWebhookEvent(
  provider: PaymentProvider,
  eventId: string,
  payloadRaw: Prisma.InputJsonValue,
  payload: WebhookPayload,
  metrics: { webhookProcessed: number; webhookFailed: number },
): Promise<{ status: number; body: object }> {
  let eventRecord = await prisma.webhookEvent.findUnique({
    where: { provider_eventId: { provider, eventId } },
  });

  if (!eventRecord) {
    try {
      eventRecord = await prisma.webhookEvent.create({
        data: {
          provider,
          eventType: payload.eventType,
          eventId,
          payload: payloadRaw,
          status: "received",
        },
      });
    } catch (error) {
      const prismaError = error as { code?: string };
      if (prismaError.code !== "P2002") throw error;
      eventRecord = await prisma.webhookEvent.findUnique({
        where: { provider_eventId: { provider, eventId } },
      });
    }
  }

  if (eventRecord?.status === "processed") {
    return { status: 200, body: { message: "already processed" } };
  }

  const tx = await prisma.transaction.findFirst({
    where: { provider, gatewayReference: payload.reference },
    include: { cycle: true },
  });
  if (!tx) {
    metrics.webhookFailed += 1;
    await prisma.webhookEvent.update({
      where: { provider_eventId: { provider, eventId } },
      data: {
        status: "failed",
        errorMessage: "Unknown transaction reference",
      },
    });
    return {
      status: 202,
      body: { message: "accepted for retry, transaction unknown" },
    };
  }

  if (payload.success && payload.amountPesewas !== undefined) {
    const expectedPesewas = Math.round(
      Number(tx.amount.add(tx.feeCharged).toString()) * 100,
    );
    if (payload.amountPesewas !== expectedPesewas) {
      metrics.webhookFailed += 1;
      await prisma.webhookEvent.update({
        where: { provider_eventId: { provider, eventId } },
        data: {
          status: "failed",
          errorMessage: `Amount mismatch: expected ${expectedPesewas}, got ${payload.amountPesewas}`,
        },
      });
      return { status: 400, body: { message: "Webhook amount mismatch" } };
    }
  }

  await prisma.$transaction(async (trx) => {
    const currentTx = await trx.transaction.findUnique({
      where: { id: tx.id },
      include: { cycle: true },
    });
    if (!currentTx) throw new Error("transaction disappeared");

    if (payload.success) {
      if (currentTx.status !== TransactionStatus.success) {
        const paidAt = new Date();
        await trx.transaction.update({
          where: { id: tx.id },
          data: { status: TransactionStatus.success, paidAt },
        });
        await trx.paymentAttempt.updateMany({
          where: { transactionId: tx.id },
          data: { status: TransactionStatus.success, lastError: null },
        });

        if (currentTx.amount.greaterThan(amlThreshold)) {
          const existingFlag = await trx.amlFlag.findFirst({
            where: { transactionId: tx.id },
            select: { id: true },
          });
          if (!existingFlag) {
            await trx.amlFlag.create({
              data: {
                userId: tx.payerId,
                transactionId: tx.id,
                threshold: amlThreshold,
                reason: "Transaction amount exceeded GHS 5,000 threshold",
              },
            });
          }
        }

        const groupMembers = await trx.groupMember.findMany({
          where: { groupId: currentTx.cycle.groupId },
        });
        await trx.notificationJob.createMany({
          data: groupMembers.map((member) => ({
            groupId: currentTx.cycle.groupId,
            cycleId: currentTx.cycleId,
            recipientId: member.userId,
            channel: NotificationChannel.push,
            type: NotificationType.payment_received,
            scheduledFor: new Date(),
            metadata: { payerId: currentTx.payerId },
          })),
        });

        await applyScoreAndBadges(trx, currentTx.payerId, currentTx.cycleId);
      }
    } else {
      await trx.transaction.update({
        where: { id: tx.id },
        data: { status: TransactionStatus.failed },
      });
      await trx.paymentAttempt.updateMany({
        where: { transactionId: tx.id },
        data: {
          status: TransactionStatus.failed,
          lastError: "Gateway marked as failed",
        },
      });
    }
  });

  if (payload.success) {
    await checkAndTriggerPayout(tx.cycleId);
  }

  metrics.webhookProcessed += 1;
  await prisma.webhookEvent.update({
    where: { provider_eventId: { provider, eventId } },
    data: { status: "processed", processedAt: new Date(), errorMessage: null },
  });
  return { status: 200, body: { message: "ok" } };
}

export async function processTransferWebhookEvent(
  provider: PaymentProvider,
  eventId: string,
  payloadRaw: Prisma.InputJsonValue,
  transferReference: string,
  success: boolean,
  failureReason?: string,
  metrics?: { webhookProcessed: number },
): Promise<{ status: number; body: object }> {
  let eventRecord = await prisma.webhookEvent.findUnique({
    where: { provider_eventId: { provider, eventId } },
  });

  if (!eventRecord) {
    try {
      eventRecord = await prisma.webhookEvent.create({
        data: {
          provider,
          eventType: "transfer",
          eventId,
          payload: payloadRaw,
          status: "received",
        },
      });
    } catch (error) {
      const prismaError = error as { code?: string };
      if (prismaError.code !== "P2002") throw error;
      eventRecord = await prisma.webhookEvent.findUnique({
        where: { provider_eventId: { provider, eventId } },
      });
    }
  }

  if (eventRecord?.status === "processed") {
    return { status: 200, body: { message: "already processed" } };
  }

  if (success) {
    await markPayoutSuccess(transferReference);
  } else {
    await markPayoutFailed(
      transferReference,
      failureReason ?? "Transfer failed",
    );
  }

  if (metrics) metrics.webhookProcessed += 1;
  await prisma.webhookEvent.update({
    where: { provider_eventId: { provider, eventId } },
    data: { status: "processed", processedAt: new Date(), errorMessage: null },
  });

  return { status: 200, body: { message: "ok" } };
}
