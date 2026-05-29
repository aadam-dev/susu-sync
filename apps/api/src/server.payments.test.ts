import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./services/payments", () => ({
  calculateFee: vi.fn(() => ({ toString: () => "2" })),
  initiatePaystackPayment: vi.fn(),
  reconcileTransactionByReference: vi.fn(),
}));

vi.mock("./services/payouts", () => ({
  checkAndTriggerPayout: vi.fn(),
  markPayoutSuccess: vi.fn(),
  markPayoutFailed: vi.fn(),
}));

vi.mock("./providers/notifications/sms", () => ({
  sendOtpSms: vi.fn(),
}));

const mocks = vi.hoisted(() => {
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = "test-jwt-secret";
  process.env.PAYSTACK_WEBHOOK_SECRET = "paystack-test-secret";
  process.env.INTERNAL_API_TOKEN = "internal-test-token";

  const prisma = {
    groupMember: { findUnique: vi.fn() },
    user: { findUnique: vi.fn() },
    auditLog: { create: vi.fn() },
  };
  return { prisma };
});

vi.mock("@sususync/db", () => ({ prisma: mocks.prisma }));

import { app } from "./server";
import { initiatePaystackPayment } from "./services/payments";

describe("payment PIN gate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.prisma.groupMember.findUnique.mockResolvedValue({ id: "m1" });
  });

  afterAll(async () => {
    await app.close();
  });

  it("rejects payment initiate without PIN step-up header", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/payments/initiate",
      payload: { groupId: "grp_1", cycleId: "cyc_1" },
      headers: {
        authorization: "Bearer fake",
        "content-type": "application/json",
        "x-idempotency-key": "idem_test_key_12345",
      },
    });

    expect(response.statusCode).toBe(401);
    expect(initiatePaystackPayment).not.toHaveBeenCalled();
  });
});
