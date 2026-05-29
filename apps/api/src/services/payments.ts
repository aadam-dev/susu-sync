import { PaymentProvider, Prisma, TransactionStatus } from "@prisma/client";
import { prisma } from "@sususync/db";
import {
  chargeMobileMoney,
  generatePaymentReference,
  toPesewas,
  verifyTransaction,
} from "../providers/paystack";
import { checkAndTriggerPayout } from "./payouts";

export function calculateFee(amount: Prisma.Decimal): Prisma.Decimal {
  const onePercent = amount.mul(new Prisma.Decimal(0.01));
  return Prisma.Decimal.max(onePercent, new Prisma.Decimal(2));
}

export type InitiatePaymentResult = {
  transactionId?: string;
  gatewayReference?: string;
  provider: PaymentProvider;
  reused: boolean;
  authorizationUrl?: string;
  accessCode?: string;
  channel?: string;
  displayText?: string;
  message: string;
};

export async function initiatePaystackPayment(params: {
  userId: string;
  groupId: string;
  cycleId: string;
  idempotencyKey: string;
}): Promise<InitiatePaymentResult> {
  const group = await prisma.group.findUnique({ where: { id: params.groupId } });
  const cycle = await prisma.cycle.findUnique({ where: { id: params.cycleId } });
  if (!group || !cycle || cycle.groupId !== group.id) {
    throw new Error("Group or cycle not found");
  }

  const payer = await prisma.user.findUnique({ where: { id: params.userId } });
  if (!payer) throw new Error("User not found");

  const fee = calculateFee(group.contributionAmount);
  const total = group.contributionAmount.add(fee);
  const reference = generatePaymentReference();
  const provider = PaymentProvider.paystack;

  const dbResult = await prisma.$transaction(async (trx) => {
    const priorSuccess = await trx.transaction.findFirst({
      where: {
        cycleId: cycle.id,
        payerId: params.userId,
        status: TransactionStatus.success,
      },
    });
    if (priorSuccess) {
      throw new Error("This cycle is already paid by this member");
    }

    const existingAttempt = await trx.paymentAttempt.findUnique({
      where: { idempotencyKey: params.idempotencyKey },
    });

    if (existingAttempt?.transactionId) {
      const existingTx = await trx.transaction.findUnique({
        where: { id: existingAttempt.transactionId },
      });
      if (existingTx) {
        return { tx: existingTx, reused: true };
      }
    }

    const tx = await trx.transaction.create({
      data: {
        cycleId: cycle.id,
        payerId: params.userId,
        amount: group.contributionAmount,
        feeCharged: fee,
        gatewayReference: reference,
        provider,
      },
    });

    if (existingAttempt) {
      await trx.paymentAttempt.update({
        where: { id: existingAttempt.id },
        data: { transactionId: tx.id, status: TransactionStatus.initiated },
      });
    } else {
      await trx.paymentAttempt.create({
        data: {
          groupId: group.id,
          cycleId: cycle.id,
          payerId: params.userId,
          provider,
          idempotencyKey: params.idempotencyKey,
          transactionId: tx.id,
          status: TransactionStatus.initiated,
        },
      });
    }

    return { tx, reused: false };
  });

  if (dbResult.reused && dbResult.tx) {
    return {
      transactionId: dbResult.tx.id,
      gatewayReference: dbResult.tx.gatewayReference,
      provider,
      reused: true,
      authorizationUrl: dbResult.tx.authorizationUrl ?? undefined,
      accessCode: dbResult.tx.paystackAccessCode ?? undefined,
      channel: dbResult.tx.channel ?? undefined,
      message: "Payment already initiated",
    };
  }

  const phone = payer.momoNumber ?? payer.phoneNumber;
  const network = payer.momoNetwork ?? "mtn";
  const email = payer.email ?? `${payer.phoneNumber.replace(/\D/g, "")}@sususync.app`;

  const charge = await chargeMobileMoney({
    email,
    amountPesewas: toPesewas(Number(total.toString())),
    reference,
    phone,
    network,
    metadata: {
      groupId: group.id,
      cycleId: cycle.id,
      payerId: params.userId,
    },
  });

  await prisma.transaction.update({
    where: { id: dbResult.tx!.id },
    data: {
      authorizationUrl: charge.authorizationUrl,
      paystackAccessCode: charge.accessCode,
      channel: charge.channel,
      metadata: {
        displayText: charge.displayText,
        paystackStatus: charge.status,
      },
    },
  });

  return {
    transactionId: dbResult.tx!.id,
    gatewayReference: reference,
    provider,
    reused: false,
    authorizationUrl: charge.authorizationUrl,
    accessCode: charge.accessCode,
    channel: charge.channel,
    displayText: charge.displayText,
    message:
      charge.displayText ??
      "Approve the MoMo prompt on your phone to complete payment.",
  };
}

export async function reconcileTransactionByReference(
  reference: string,
): Promise<"success" | "failed" | "pending"> {
  const tx = await prisma.transaction.findFirst({
    where: { gatewayReference: reference, provider: PaymentProvider.paystack },
  });
  if (!tx || tx.status === TransactionStatus.success) {
    return tx?.status === TransactionStatus.success ? "success" : "pending";
  }

  const verified = await verifyTransaction(reference);
  if (verified.status === "success") {
    await prisma.$transaction(async (trx) => {
      await trx.transaction.update({
        where: { id: tx.id },
        data: { status: TransactionStatus.success, paidAt: new Date() },
      });
      await trx.paymentAttempt.updateMany({
        where: { transactionId: tx.id },
        data: { status: TransactionStatus.success, lastError: null },
      });
    });
    await checkAndTriggerPayout(tx.cycleId);
    return "success";
  }

  if (verified.status === "failed" || verified.status === "abandoned") {
    await prisma.transaction.update({
      where: { id: tx.id },
      data: { status: TransactionStatus.failed },
    });
    return "failed";
  }

  return "pending";
}
