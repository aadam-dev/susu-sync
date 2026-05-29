import { createHmac } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./services/payouts", () => ({
  checkAndTriggerPayout: vi.fn().mockResolvedValue(undefined),
  markPayoutSuccess: vi.fn().mockResolvedValue(undefined),
  markPayoutFailed: vi.fn().mockResolvedValue(undefined),
  ensurePaystackRecipient: vi.fn(),
}));

const mocks = vi.hoisted(() => {
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = "test-jwt-secret";
  process.env.PAYSTACK_WEBHOOK_SECRET = "paystack-test-secret";

  const prisma = {
    webhookEvent: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  };
  return { prisma };
});

vi.mock("@sususync/db", () => ({ prisma: mocks.prisma }));

import { app } from "./server";
import { markPayoutSuccess } from "./services/payouts";

describe("transfer webhook handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it("processes transfer.success and marks payout paid", async () => {
    const payload = {
      event: "transfer.success",
      data: { reference: "po_ref_123", status: "success" },
    };
    const raw = JSON.stringify(payload);
    const signature = createHmac("sha512", "paystack-test-secret").update(raw).digest("hex");

    mocks.prisma.webhookEvent.findUnique.mockResolvedValue(null);
    mocks.prisma.webhookEvent.create.mockResolvedValue({ id: "evt_t1", status: "received" });
    mocks.prisma.webhookEvent.update.mockResolvedValue({ id: "evt_t1", status: "processed" });

    const response = await app.inject({
      method: "POST",
      url: "/payments/webhooks/paystack",
      payload,
      headers: {
        "content-type": "application/json",
        "x-paystack-signature": signature,
      },
    });

    expect(response.statusCode).toBe(200);
    expect(markPayoutSuccess).toHaveBeenCalledWith("po_ref_123");
  });
});
