import { randomInt } from "node:crypto";

const PAYSTACK_BASE = "https://api.paystack.co";

export type PaystackChargeResult = {
  reference: string;
  accessCode?: string;
  authorizationUrl?: string;
  status: string;
  displayText?: string;
  channel?: string;
};

export type PaystackVerifyResult = {
  reference: string;
  status: string;
  amount: number;
  paidAt?: string;
};

export type PaystackRecipientResult = {
  recipientCode: string;
};

export type PaystackTransferResult = {
  transferCode: string;
  reference: string;
  status: string;
};

function getSecretKey(): string {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) {
    throw new Error("PAYSTACK_SECRET_KEY is not configured");
  }
  return key;
}

async function paystackRequest<T>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const response = await fetch(`${PAYSTACK_BASE}${path}`, {
    method: options.method ?? "GET",
    headers: {
      Authorization: `Bearer ${getSecretKey()}`,
      "Content-Type": "application/json",
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const json = (await response.json()) as {
    status: boolean;
    message: string;
    data: T;
  };

  if (!response.ok || !json.status) {
    throw new Error(json.message || `Paystack request failed: ${path}`);
  }

  return json.data;
}

export function generatePaymentReference(): string {
  return `ss_${Date.now()}_${randomInt(100000, 999999)}`;
}

export function toPesewas(amountGhs: number): number {
  return Math.round(amountGhs * 100);
}

export function paystackMomoProvider(network: string): string {
  switch (network) {
    case "mtn":
      return "mtn";
    case "vodafone":
      return "vod";
    case "airteltigo":
      return "tgo";
    default:
      return "mtn";
  }
}

export async function chargeMobileMoney(params: {
  email: string;
  amountPesewas: number;
  reference: string;
  phone: string;
  network: string;
  metadata?: Record<string, string>;
}): Promise<PaystackChargeResult> {
  const data = await paystackRequest<{
    reference: string;
    access_code?: string;
    authorization_url?: string;
    status: string;
    display_text?: string;
    channel?: string;
  }>("/charge", {
    method: "POST",
    body: {
      email: params.email,
      amount: params.amountPesewas,
      reference: params.reference,
      currency: "GHS",
      mobile_money: {
        phone: params.phone.replace(/^\+233/, "0").replace(/^233/, "0"),
        provider: paystackMomoProvider(params.network),
      },
      metadata: params.metadata,
    },
  });

  return {
    reference: data.reference,
    accessCode: data.access_code,
    authorizationUrl: data.authorization_url,
    status: data.status,
    displayText: data.display_text,
    channel: data.channel,
  };
}

export async function verifyTransaction(
  reference: string,
): Promise<PaystackVerifyResult> {
  const data = await paystackRequest<{
    reference: string;
    status: string;
    amount: number;
    paid_at?: string;
  }>(`/transaction/verify/${encodeURIComponent(reference)}`);

  return {
    reference: data.reference,
    status: data.status,
    amount: data.amount,
    paidAt: data.paid_at,
  };
}

export async function createTransferRecipient(params: {
  name: string;
  phone: string;
  network: string;
}): Promise<PaystackRecipientResult> {
  const phone = params.phone.replace(/^\+233/, "0").replace(/^233/, "0");
  const data = await paystackRequest<{ recipient_code: string }>(
    "/transferrecipient",
    {
      method: "POST",
      body: {
        type: "mobile_money",
        name: params.name,
        account_number: phone,
        bank_code: paystackMomoProvider(params.network),
        currency: "GHS",
      },
    },
  );

  return { recipientCode: data.recipient_code };
}

export async function initiateTransfer(params: {
  amountPesewas: number;
  recipientCode: string;
  reference: string;
  reason: string;
}): Promise<PaystackTransferResult> {
  const data = await paystackRequest<{
    transfer_code: string;
    reference: string;
    status: string;
  }>("/transfer", {
    method: "POST",
    body: {
      source: "balance",
      amount: params.amountPesewas,
      recipient: params.recipientCode,
      reference: params.reference,
      reason: params.reason,
      currency: "GHS",
    },
  });

  return {
    transferCode: data.transfer_code,
    reference: data.reference,
    status: data.status,
  };
}

export async function verifyTransfer(
  reference: string,
): Promise<{ status: string; transferCode?: string }> {
  const data = await paystackRequest<{
    status: string;
    transfer_code?: string;
  }>(`/transfer/verify/${encodeURIComponent(reference)}`);

  return {
    status: data.status,
    transferCode: data.transfer_code,
  };
}
