import {
  NotificationChannel,
  NotificationType,
  PaymentProvider,
  PayoutStatus,
  Prisma,
  TransactionStatus,
} from "@prisma/client";
import { prisma } from "@sususync/db";
import {
  createTransferRecipient,
  generatePaymentReference,
  initiateTransfer,
  toPesewas,
} from "../providers/paystack";

export async function ensurePaystackRecipient(userId: string): Promise<string> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new Error("User not found");
  if (user.paystackRecipientCode) return user.paystackRecipientCode;
  if (!user.momoNumber || !user.momoNetwork) {
    throw new Error("Beneficiary must set a MoMo wallet before payout");
  }

  const recipient = await createTransferRecipient({
    name: user.fullName,
    phone: user.momoNumber,
    network: user.momoNetwork,
  });

  await prisma.user.update({
    where: { id: userId },
    data: { paystackRecipientCode: recipient.recipientCode },
  });

  return recipient.recipientCode;
}

export async function checkAndTriggerPayout(cycleId: string): Promise<void> {
  const cycle = await prisma.cycle.findUnique({
    where: { id: cycleId },
    include: {
      group: { include: { members: true } },
      beneficiary: true,
      transactions: { where: { status: TransactionStatus.success } },
      payout: true,
    },
  });

  if (!cycle || cycle.payout || cycle.payoutStatus === PayoutStatus.paid) {
    return;
  }

  const memberIds = cycle.group.members.map((m) => m.userId);
  const paidMemberIds = new Set(cycle.transactions.map((t) => t.payerId));
  const allPaid = memberIds.every((id) => paidMemberIds.has(id));

  if (!allPaid) return;

  const potAmount = cycle.group.contributionAmount.mul(memberIds.length);
  const transferReference = generatePaymentReference().replace("ss_", "po_");

  const recipientCode = await ensurePaystackRecipient(cycle.beneficiaryId);

  const payout = await prisma.$transaction(async (trx) => {
    const existing = await trx.payout.findUnique({ where: { cycleId } });
    if (existing) return existing;

    await trx.cycle.update({
      where: { id: cycleId },
      data: { fundedAt: new Date(), payoutStatus: PayoutStatus.processing },
    });

    return trx.payout.create({
      data: {
        cycleId,
        beneficiaryId: cycle.beneficiaryId,
        amount: potAmount,
        provider: PaymentProvider.paystack,
        transferReference,
        status: PayoutStatus.processing,
      },
    });
  });

  try {
    const transfer = await initiateTransfer({
      amountPesewas: toPesewas(Number(potAmount.toString())),
      recipientCode,
      reference: transferReference,
      reason: `SusuSync cycle ${cycle.cycleNumber} payout`,
    });

    await prisma.payout.update({
      where: { id: payout.id },
      data: { transferCode: transfer.transferCode },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Transfer failed";
    await prisma.$transaction(async (trx) => {
      await trx.payout.update({
        where: { id: payout.id },
        data: { status: PayoutStatus.failed, failureReason: message },
      });
      await trx.cycle.update({
        where: { id: cycleId },
        data: { payoutStatus: PayoutStatus.failed },
      });
      await trx.notificationJob.create({
        data: {
          groupId: cycle.groupId,
          cycleId,
          recipientId: cycle.beneficiaryId,
          channel: NotificationChannel.push,
          type: NotificationType.payout_failed,
          scheduledFor: new Date(),
          metadata: { reason: message },
        },
      });
    });
  }
}

export async function markPayoutSuccess(
  transferReference: string,
): Promise<void> {
  const payout = await prisma.payout.findUnique({
    where: { transferReference },
    include: { cycle: true },
  });
  if (!payout || payout.status === PayoutStatus.paid) return;

  await prisma.$transaction(async (trx) => {
    await trx.payout.update({
      where: { id: payout.id },
      data: { status: PayoutStatus.paid },
    });
    await trx.cycle.update({
      where: { id: payout.cycleId },
      data: {
        payoutStatus: PayoutStatus.paid,
        isCompleted: true,
      },
    });
    await trx.notificationJob.create({
      data: {
        groupId: payout.cycle.groupId,
        cycleId: payout.cycleId,
        recipientId: payout.beneficiaryId,
        channel: NotificationChannel.push,
        type: NotificationType.payout_sent,
        scheduledFor: new Date(),
        metadata: { amount: payout.amount.toString() },
      },
    });
  });
}

export async function markPayoutFailed(
  transferReference: string,
  reason: string,
): Promise<void> {
  const payout = await prisma.payout.findUnique({
    where: { transferReference },
    include: { cycle: true },
  });
  if (!payout || payout.status === PayoutStatus.paid) return;

  await prisma.$transaction(async (trx) => {
    await trx.payout.update({
      where: { id: payout.id },
      data: { status: PayoutStatus.failed, failureReason: reason },
    });
    await trx.cycle.update({
      where: { id: payout.cycleId },
      data: { payoutStatus: PayoutStatus.failed },
    });
    await trx.notificationJob.create({
      data: {
        groupId: payout.cycle.groupId,
        cycleId: payout.cycleId,
        recipientId: payout.beneficiaryId,
        channel: NotificationChannel.push,
        type: NotificationType.payout_failed,
        scheduledFor: new Date(),
        metadata: { reason },
      },
    });
  });
}
