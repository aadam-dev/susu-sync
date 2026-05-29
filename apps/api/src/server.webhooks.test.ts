import { createHmac } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma, TransactionStatus } from "@prisma/client";

const mocks = vi.hoisted(() => {
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = "test-jwt-secret";
  process.env.PAYSTACK_WEBHOOK_SECRET = "paystack-test-secret";
  process.env.HUBTEL_WEBHOOK_SECRET = "hubtel-test-secret";
  process.env.INTERNAL_API_TOKEN = "internal-test-token";

  const txClient = {
    transaction: {
      findUnique: vi.fn(),
      update: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
    },
    paymentAttempt: {
      updateMany: vi.fn(),
    },
    groupMember: {
      findMany: vi.fn(),
    },
    notificationJob: {
      createMany: vi.fn(),
    },
    amlFlag: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    user: {
      update: vi.fn(),
    },
    userBadge: {
      upsert: vi.fn(),
    },
  };

  const prisma = {
    webhookEvent: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    transaction: {
      findFirst: vi.fn(),
    },
    $transaction: vi.fn(),
    auditLog: {
      create: vi.fn(),
    },
  };

  return { prisma, txClient };
});

vi.mock("@sususync/db", () => ({
  prisma: mocks.prisma,
}));

vi.mock("./services/payouts", () => ({
  checkAndTriggerPayout: vi.fn().mockResolvedValue(undefined),
  markPayoutSuccess: vi.fn().mockResolvedValue(undefined),
  markPayoutFailed: vi.fn().mockResolvedValue(undefined),
}));

import { app } from "./server";

describe("webhook security and replay behavior", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.prisma.$transaction.mockImplementation(async (callback: (client: typeof mocks.txClient) => unknown) =>
      callback(mocks.txClient),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it("rejects invalid paystack webhook signatures", async () => {
    const payload = {
      event: "charge.success",
      data: { reference: "ref_invalid_sig", status: "success" },
    };

    const response = await app.inject({
      method: "POST",
      url: "/payments/webhooks/paystack",
      payload,
      headers: {
        "content-type": "application/json",
        "x-paystack-signature": "deadbeef",
      },
    });

    expect(response.statusCode).toBe(401);
    expect(mocks.prisma.webhookEvent.create).not.toHaveBeenCalled();
  });

  it("processes valid paystack webhook and handles replay safely", async () => {
    const payload = {
      event: "charge.success",
      data: { reference: "ref_success_1", status: "success" },
    };
    const raw = JSON.stringify(payload);
    const signature = createHmac("sha512", "paystack-test-secret").update(raw).digest("hex");

    mocks.prisma.webhookEvent.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: "evt_2",
      status: "processed",
    });
    mocks.prisma.webhookEvent.create.mockResolvedValue({
      id: "evt_1",
      status: "received",
    });
    mocks.prisma.webhookEvent.update.mockResolvedValue({
      id: "evt_1",
      status: "processed",
    });
    mocks.prisma.transaction.findFirst.mockResolvedValue({
      id: "txn_1",
      cycleId: "cycle_1",
      payerId: "user_1",
      amount: new Prisma.Decimal(200),
      status: TransactionStatus.initiated,
      cycle: { groupId: "group_1" },
    });
    mocks.txClient.transaction.findUnique.mockResolvedValue({
      id: "txn_1",
      cycleId: "cycle_1",
      payerId: "user_1",
      amount: new Prisma.Decimal(200),
      status: TransactionStatus.initiated,
      cycle: { groupId: "group_1", dueDate: new Date() },
    });
    mocks.txClient.groupMember.findMany.mockResolvedValue([]);
    mocks.txClient.transaction.findFirst.mockResolvedValue(null);
    mocks.txClient.transaction.count.mockResolvedValue(0);

    const firstResponse = await app.inject({
      method: "POST",
      url: "/payments/webhooks/paystack",
      payload,
      headers: {
        "content-type": "application/json",
        "x-paystack-signature": signature,
      },
    });
    expect(firstResponse.statusCode).toBe(200);
    expect(mocks.prisma.webhookEvent.update).toHaveBeenCalled();

    const replayResponse = await app.inject({
      method: "POST",
      url: "/payments/webhooks/paystack",
      payload,
      headers: {
        "content-type": "application/json",
        "x-paystack-signature": signature,
      },
    });
    expect(replayResponse.statusCode).toBe(200);
    expect(replayResponse.json()).toEqual({ message: "already processed" });
  });
});
