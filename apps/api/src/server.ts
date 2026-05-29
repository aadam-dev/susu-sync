import "dotenv/config";
import bcrypt from "bcryptjs";
import {
  createHmac,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import Fastify, { FastifyReply, FastifyRequest } from "fastify";
import jwt from "jsonwebtoken";
import {
  amlReviewSchema,
  consentSchema,
  createGroupSchema,
  initiatePaymentSchema,
  internalDispatchSchema,
  kycUploadSchema,
  manualRotationSchema,
  otpRequestSchema,
  otpVerifySchema,
  registerDeviceSchema,
  setMomoWalletSchema,
  setPinSchema,
  staleReconcileSchema,
  updateProfileSchema,
  verifyPinSchema,
} from "@sususync/contracts";
import {
  KycStatus,
  NotificationChannel,
  NotificationType,
  PaymentProvider,
  Prisma,
  TransactionStatus,
} from "@prisma/client";
import { prisma } from "@sususync/db";
import { featureFlags } from "./config/featureFlags";
import { publicUserSelect, sanitizeUser, type UserLike } from "./lib/userSerializer";
import { sendOtpSms } from "./providers/notifications/sms";
import { calculateFee, initiatePaystackPayment, reconcileTransactionByReference } from "./services/payments";
import { dispatchNotificationJob } from "./providers/notifications";
import {
  processChargeWebhookEvent,
  processTransferWebhookEvent,
} from "./services/webhooks";

declare module "fastify" {
  interface FastifyRequest {
    rawBody?: string;
  }
}

type AuthUser = {
  userId: string;
  phoneNumber: string;
};

type WebhookPayload = {
  eventType: string;
  reference: string;
  success: boolean;
  amountPesewas?: number;
};

export const app = Fastify({ logger: true });
const otpTtlMinutes = 5;
const otpMaxAttempts = 5;
const requestMetrics = {
  total: 0,
  error: 0,
  webhookProcessed: 0,
  webhookFailed: 0,
};

const pinStepUpTokens = new Map<string, { userId: string; expiresAt: number }>();
const PIN_STEP_UP_MS = 10 * 60 * 1000;
const MAX_PIN_ATTEMPTS = 5;
const PIN_LOCK_MINUTES = 15;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

const jwtSecret = requireEnv("JWT_SECRET");
const otpSecret = process.env.OTP_SECRET ?? jwtSecret;
const inviteTokenSecret = process.env.INVITE_TOKEN_SECRET ?? jwtSecret;
const internalApiToken = process.env.INTERNAL_API_TOKEN ?? "";
const paystackWebhookSecret =
  process.env.PAYSTACK_WEBHOOK_SECRET ?? process.env.PAYSTACK_SECRET_KEY ?? "";
const hubtelWebhookSecret = process.env.HUBTEL_WEBHOOK_SECRET ?? "";

app.addContentTypeParser(
  "application/json",
  { parseAs: "string" },
  (req, body, done) => {
    const raw = typeof body === "string" ? body : body.toString("utf8");
    try {
      req.rawBody = raw;
      done(null, JSON.parse(raw));
    } catch (error) {
      done(error as Error, undefined);
    }
  },
);

app.addHook("onResponse", async (_req, res) => {
  requestMetrics.total += 1;
  if (res.statusCode >= 400) requestMetrics.error += 1;
});

function createToken(payload: AuthUser): string {
  return jwt.sign(payload, jwtSecret, { expiresIn: "12h" });
}

function hashOtp(phoneNumber: string, otp: string): string {
  return createHmac("sha256", otpSecret)
    .update(`${phoneNumber}:${otp}`)
    .digest("hex");
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function getCurrentDateMinusMinutes(minutes: number): Date {
  const time = new Date();
  time.setMinutes(time.getMinutes() - minutes);
  return time;
}

function isGhanaPhoneNumber(phoneNumber: string): boolean {
  const normalized = phoneNumber.replace(/\s+/g, "");
  return /^(\+233|233|0)\d{9}$/.test(normalized);
}

function signatureMatches(
  givenSignature: string,
  payload: string,
  secret: string,
  algorithm: "sha256" | "sha512",
): boolean {
  if (!secret) return false;
  const expected = createHmac(algorithm, secret).update(payload).digest("hex");
  const left = Buffer.from(givenSignature.trim().toLowerCase(), "hex");
  const right = Buffer.from(expected, "hex");
  if (left.length !== right.length || left.length === 0) return false;
  return timingSafeEqual(left, right);
}

function shuffleFisherYates<T>(input: T[]): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getRawPayload(req: FastifyRequest): string {
  return req.rawBody ?? JSON.stringify(req.body ?? {});
}

async function writeAuditLog(
  actorUserId: string | null,
  eventType: string,
  targetType: string,
  targetId?: string,
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      actorUserId,
      eventType,
      targetType,
      targetId,
    },
  });
}

async function authGuard(
  req: FastifyRequest,
  res: FastifyReply,
): Promise<AuthUser | undefined> {
  const authorization = req.headers.authorization;
  if (!authorization?.startsWith("Bearer ")) {
    res.status(401).send({ message: "Missing auth token" });
    return undefined;
  }
  try {
    return jwt.verify(authorization.slice(7), jwtSecret) as AuthUser;
  } catch {
    res.status(401).send({ message: "Invalid auth token" });
    return undefined;
  }
}

async function internalGuard(
  req: FastifyRequest,
  res: FastifyReply,
): Promise<boolean> {
  if (!internalApiToken) {
    res.status(503).send({ message: "Internal operations token not configured" });
    return false;
  }
  const token = req.headers["x-internal-token"];
  if (typeof token !== "string" || token !== internalApiToken) {
    res.status(403).send({ message: "Forbidden internal route access" });
    return false;
  }
  return true;
}

async function ensureGroupAccess(
  userId: string,
  groupId: string,
): Promise<boolean> {
  const group = await prisma.group.findFirst({
    where: {
      id: groupId,
      OR: [{ adminId: userId }, { members: { some: { userId } } }],
    },
    select: { id: true },
  });
  return Boolean(group);
}

async function ensureGroupAdmin(
  userId: string,
  groupId: string,
): Promise<boolean> {
  const group = await prisma.group.findUnique({ where: { id: groupId } });
  return Boolean(group && group.adminId === userId);
}

async function getCurrentCycle(groupId: string) {
  const now = new Date();
  const upcoming = await prisma.cycle.findFirst({
    where: { groupId, dueDate: { gte: now } },
    include: { beneficiary: { select: publicUserSelect } },
    orderBy: { dueDate: "asc" },
  });
  if (upcoming) {
    return {
      ...upcoming,
      beneficiary: sanitizeUser(upcoming.beneficiary as UserLike),
    };
  }
  const fallback = await prisma.cycle.findFirst({
    where: { groupId, isCompleted: false },
    include: { beneficiary: { select: publicUserSelect } },
    orderBy: { dueDate: "desc" },
  });
  if (!fallback) return null;
  return {
    ...fallback,
    beneficiary: sanitizeUser(fallback.beneficiary as UserLike),
  };
}

async function scheduleCycleReminders(
  tx: Prisma.TransactionClient,
  groupId: string,
  cycleId: string,
  dueDate: Date,
): Promise<void> {
  const members = await tx.groupMember.findMany({ where: { groupId } });
  const jobs = members.flatMap((member) => [
    {
      groupId,
      cycleId,
      recipientId: member.userId,
      type: NotificationType.reminder_t_minus_3,
      channel: NotificationChannel.push,
      scheduledFor: addDays(dueDate, -3),
    },
    {
      groupId,
      cycleId,
      recipientId: member.userId,
      type: NotificationType.reminder_t_minus_1,
      channel: NotificationChannel.push,
      scheduledFor: addDays(dueDate, -1),
    },
    {
      groupId,
      cycleId,
      recipientId: member.userId,
      type: NotificationType.reminder_t_minus_0,
      channel: NotificationChannel.push,
      scheduledFor: dueDate,
    },
  ]);
  await tx.notificationJob.createMany({ data: jobs });
}

function createPinStepUpToken(userId: string): string {
  const token = `pin_${userId}_${Date.now()}_${randomInt(10000, 99999)}`;
  pinStepUpTokens.set(token, {
    userId,
    expiresAt: Date.now() + PIN_STEP_UP_MS,
  });
  return token;
}

function validatePinStepUp(userId: string, header?: string | string[]): boolean {
  if (typeof header !== "string") return false;
  const record = pinStepUpTokens.get(header);
  if (!record || record.userId !== userId || record.expiresAt < Date.now()) {
    return false;
  }
  return true;
}

app.get("/health", async () => ({ status: "ok" }));

app.get("/health/readiness", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { status: "ready" };
  } catch {
    return res.status(503).send({ status: "not_ready" });
  }
});

app.get("/health/flags", async (req, res) => {
  const internal = await internalGuard(req, res);
  if (!internal) return;
  return res.send({ featureFlags });
});

app.get("/metrics", async (_req, res) => {
  const errorRate =
    requestMetrics.total === 0 ? 0 : requestMetrics.error / requestMetrics.total;
  const output = [
    "# HELP sususync_requests_total Total API responses",
    "# TYPE sususync_requests_total counter",
    `sususync_requests_total ${requestMetrics.total}`,
    "# HELP sususync_request_error_rate Ratio of error responses",
    "# TYPE sususync_request_error_rate gauge",
    `sususync_request_error_rate ${errorRate}`,
    "# HELP sususync_webhook_processed_total Processed webhook events",
    "# TYPE sususync_webhook_processed_total counter",
    `sususync_webhook_processed_total ${requestMetrics.webhookProcessed}`,
    "# HELP sususync_webhook_failed_total Failed webhook events",
    "# TYPE sususync_webhook_failed_total counter",
    `sususync_webhook_failed_total ${requestMetrics.webhookFailed}`,
  ].join("\n");
  return res.type("text/plain; version=0.0.4").send(output);
});

app.post("/auth/request-otp", async (req, res) => {
  const parsed = otpRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).send({ message: parsed.error.flatten() });
  }

  if (featureFlags.pilotRegionGhanaOnly && !isGhanaPhoneNumber(parsed.data.phoneNumber)) {
    return res
      .status(403)
      .send({ message: "Pilot is currently available for Ghana phone numbers only" });
  }

  const otp =
    process.env.NODE_ENV === "production"
      ? `${randomInt(100000, 1000000)}`
      : "123456";
  await prisma.otpChallenge.upsert({
    where: { phoneNumber: parsed.data.phoneNumber },
    create: {
      phoneNumber: parsed.data.phoneNumber,
      otpHash: hashOtp(parsed.data.phoneNumber, otp),
      expiresAt: new Date(Date.now() + otpTtlMinutes * 60 * 1000),
      attempts: 0,
    },
    update: {
      otpHash: hashOtp(parsed.data.phoneNumber, otp),
      expiresAt: new Date(Date.now() + otpTtlMinutes * 60 * 1000),
      attempts: 0,
      consumedAt: null,
    },
  });

  if (process.env.NODE_ENV === "production") {
    await sendOtpSms(parsed.data.phoneNumber, otp);
  }

  return res.send({
    message: "OTP sent",
    ...(process.env.NODE_ENV !== "production" ? { otp } : {}),
  });
});

app.post("/auth/verify-otp", async (req, res) => {
  const parsed = otpVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).send({ message: parsed.error.flatten() });
  }
  if (featureFlags.pilotRegionGhanaOnly && !isGhanaPhoneNumber(parsed.data.phoneNumber)) {
    return res.status(403).send({ message: "Unsupported phone region for pilot" });
  }

  const challenge = await prisma.otpChallenge.findUnique({
    where: { phoneNumber: parsed.data.phoneNumber },
  });
  if (!challenge || challenge.consumedAt) {
    return res.status(400).send({ message: "No active OTP challenge" });
  }
  if (challenge.expiresAt.getTime() < Date.now()) {
    return res.status(400).send({ message: "OTP expired" });
  }
  if (challenge.attempts >= otpMaxAttempts) {
    return res.status(429).send({ message: "Too many OTP attempts" });
  }

  const matches =
    challenge.otpHash === hashOtp(parsed.data.phoneNumber, parsed.data.otp);
  if (!matches) {
    await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { attempts: { increment: 1 } },
    });
    return res.status(400).send({ message: "Invalid OTP" });
  }

  const user = await prisma.user.upsert({
    where: { phoneNumber: parsed.data.phoneNumber },
    update: {},
    create: {
      phoneNumber: parsed.data.phoneNumber,
      fullName: "New User",
    },
  });
  await prisma.otpChallenge.update({
    where: { id: challenge.id },
    data: { consumedAt: new Date() },
  });

  await writeAuditLog(user.id, "auth.verify_otp", "user", user.id);
  return res.send({
    token: createToken({ userId: user.id, phoneNumber: user.phoneNumber }),
    user: sanitizeUser(user),
  });
});

app.post("/auth/set-pin", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const parsed = setPinSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).send({ message: parsed.error.flatten() });
  }

  const pinHash = await bcrypt.hash(parsed.data.pin, 10);
  await prisma.user.update({
    where: { id: user.userId },
    data: { pinHash },
  });
  await writeAuditLog(user.userId, "auth.set_pin", "user", user.userId);
  return res.send({ message: "PIN updated" });
});

app.post("/auth/verify-pin", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const parsed = verifyPinSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).send({ message: parsed.error.flatten() });
  }

  const record = await prisma.user.findUnique({ where: { id: user.userId } });
  if (!record?.pinHash) {
    return res.status(400).send({ message: "PIN not set" });
  }
  if (record.pinLockedUntil && record.pinLockedUntil.getTime() > Date.now()) {
    return res.status(429).send({ message: "PIN locked. Try again later." });
  }

  const valid = await bcrypt.compare(parsed.data.pin, record.pinHash);
  if (!valid) {
    const attempts = record.pinAttempts + 1;
    const lock =
      attempts >= MAX_PIN_ATTEMPTS
        ? new Date(Date.now() + PIN_LOCK_MINUTES * 60 * 1000)
        : null;
    await prisma.user.update({
      where: { id: user.userId },
      data: { pinAttempts: attempts, pinLockedUntil: lock },
    });
    return res.status(400).send({ message: "Invalid PIN" });
  }

  await prisma.user.update({
    where: { id: user.userId },
    data: { pinAttempts: 0, pinLockedUntil: null },
  });

  const pinStepUpToken = createPinStepUpToken(user.userId);
  return res.send({ pinStepUpToken, expiresInSeconds: PIN_STEP_UP_MS / 1000 });
});

app.post("/auth/biometric/enable", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;

  await prisma.user.update({
    where: { id: user.userId },
    data: { biometricEnabled: true },
  });
  await writeAuditLog(user.userId, "auth.enable_biometric", "user", user.userId);
  return res.send({ message: "Biometric enabled" });
});

app.post("/auth/biometric/disable", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;

  await prisma.user.update({
    where: { id: user.userId },
    data: { biometricEnabled: false },
  });
  await writeAuditLog(user.userId, "auth.disable_biometric", "user", user.userId);
  return res.send({ message: "Biometric disabled" });
});

app.get("/users/me", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const record = await prisma.user.findUnique({ where: { id: user.userId } });
  if (!record) return res.status(404).send({ message: "User not found" });
  return res.send(sanitizeUser(record));
});

app.patch("/users/me", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const profileParsed = updateProfileSchema.safeParse(req.body);
  const walletParsed = setMomoWalletSchema.safeParse(req.body);
  if (!profileParsed.success && !walletParsed.success) {
    return res.status(400).send({ message: "Invalid profile update" });
  }

  const data: Prisma.UserUpdateInput = {};
  if (profileParsed.success) {
    if (profileParsed.data.fullName) data.fullName = profileParsed.data.fullName;
    if (profileParsed.data.email) data.email = profileParsed.data.email;
  }
  if (walletParsed.success) {
    data.momoNumber = walletParsed.data.momoNumber;
    data.momoNetwork = walletParsed.data.momoNetwork;
    data.paystackRecipientCode = null;
  }

  const updated = await prisma.user.update({
    where: { id: user.userId },
    data,
  });
  return res.send(sanitizeUser(updated));
});

app.post("/users/me/devices", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const parsed = registerDeviceSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).send({ message: parsed.error.flatten() });
  }

  const device = await prisma.deviceToken.upsert({
    where: {
      userId_token: { userId: user.userId, token: parsed.data.token },
    },
    create: {
      userId: user.userId,
      token: parsed.data.token,
      platform: parsed.data.platform,
    },
    update: { platform: parsed.data.platform },
  });
  return res.send(device);
});

app.post("/kyc/upload-id", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const parsed = kycUploadSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).send({ message: parsed.error.flatten() });
  }

  const record = await prisma.kycVerification.create({
    data: {
      userId: user.userId,
      idType: parsed.data.idType,
      idNumber: parsed.data.idNumber,
      documentUrl: parsed.data.documentUrl,
      status: KycStatus.pending,
    },
  });
  await writeAuditLog(user.userId, "kyc.upload", "kyc_verification", record.id);
  return res.send(record);
});

app.get("/kyc/status", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const userRecord = await prisma.user.findUnique({ where: { id: user.userId } });
  return res.send({ kycStatus: userRecord?.kycStatus ?? KycStatus.pending });
});

app.post("/groups", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const parsed = createGroupSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).send({ message: parsed.error.flatten() });
  }
  const payload = parsed.data;

  const created = await prisma.$transaction(async (trx) => {
    if (featureFlags.strictKycGateEnabled && payload.contributionAmount > 500) {
      const actor = await trx.user.findUnique({ where: { id: user.userId } });
      if (actor?.kycStatus !== KycStatus.verified) {
        throw new Error("KYC is required for contributions above GHS 500");
      }
    }

    const group = await trx.group.create({
      data: {
        name: payload.name,
        adminId: user.userId,
        contributionAmount: new Prisma.Decimal(payload.contributionAmount),
        frequency: payload.frequency,
        startDate: new Date(payload.startDate),
      },
    });

    const uniqueMemberIds = new Set(payload.memberUserIds ?? []);
    uniqueMemberIds.add(user.userId);
    const sorted = [...uniqueMemberIds].map((userId, idx) => ({
      groupId: group.id,
      userId,
      payoutOrder: idx + 1,
    }));

    await trx.groupMember.createMany({ data: sorted });
    const intervalDays = payload.frequency === "weekly" ? 7 : 30;
    const baseDate = new Date(payload.startDate);
    for (let i = 0; i < sorted.length; i += 1) {
      const cycle = await trx.cycle.create({
        data: {
          groupId: group.id,
          cycleNumber: i + 1,
          beneficiaryId: sorted[i].userId,
          dueDate: addDays(baseDate, intervalDays * i),
        },
      });
      await scheduleCycleReminders(trx, group.id, cycle.id, cycle.dueDate);
    }
    return group;
  });

  await writeAuditLog(user.userId, "groups.create", "group", created.id);
  return res.send(created);
});

app.get("/groups", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;

  const groups = await prisma.group.findMany({
    where: {
      OR: [{ adminId: user.userId }, { members: { some: { userId: user.userId } } }],
    },
    include: {
      cycles: { orderBy: { cycleNumber: "asc" } },
    },
    orderBy: { createdAt: "desc" },
  });
  return res.send({ groups });
});

app.post("/groups/:id/invite", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;

  const groupId = (req.params as { id: string }).id;
  const isAdmin = await ensureGroupAdmin(user.userId, groupId);
  if (!isAdmin) return res.status(403).send({ message: "Not authorized" });

  const token = jwt.sign({ groupId, type: "group_invite" }, inviteTokenSecret, {
    expiresIn: "7d",
  });
  return res.send({ inviteLink: `https://sususync.app/join/${token}` });
});

app.post("/groups/join/:token", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;

  const token = (req.params as { token: string }).token;
  let groupId = "";
  try {
    const decoded = jwt.verify(token, inviteTokenSecret) as {
      groupId: string;
      type: string;
    };
    if (decoded.type !== "group_invite") throw new Error("Invalid invite type");
    groupId = decoded.groupId;
  } catch {
    return res.status(400).send({ message: "Invalid invite token" });
  }

  const group = await prisma.group.findUnique({ where: { id: groupId } });
  if (!group) return res.status(404).send({ message: "Group not found" });

  if (
    featureFlags.strictKycGateEnabled &&
    group.contributionAmount.greaterThan(new Prisma.Decimal(500))
  ) {
    const joinedUser = await prisma.user.findUnique({ where: { id: user.userId } });
    if (joinedUser?.kycStatus !== KycStatus.verified) {
      return res
        .status(403)
        .send({ message: "KYC verification required to join this group" });
    }
  }

  const maxOrder = await prisma.groupMember.aggregate({
    where: { groupId },
    _max: { payoutOrder: true },
  });

  const member = await prisma.groupMember.upsert({
    where: { groupId_userId: { groupId, userId: user.userId } },
    create: {
      groupId,
      userId: user.userId,
      payoutOrder: (maxOrder._max.payoutOrder ?? 0) + 1,
    },
    update: {},
  });

  await writeAuditLog(user.userId, "groups.join", "group_member", member.id);
  return res.send(member);
});

app.get("/groups/:id/members", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const groupId = (req.params as { id: string }).id;
  const allowed = await ensureGroupAccess(user.userId, groupId);
  if (!allowed) return res.status(403).send({ message: "Forbidden" });
  const members = await prisma.groupMember.findMany({
    where: { groupId },
    include: { user: { select: publicUserSelect } },
    orderBy: { payoutOrder: "asc" },
  });
  return members.map((member) => ({
    ...member,
    user: sanitizeUser(member.user as UserLike),
  }));
});

app.get("/groups/:id/rotation", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const groupId = (req.params as { id: string }).id;
  const allowed = await ensureGroupAccess(user.userId, groupId);
  if (!allowed) return res.status(403).send({ message: "Forbidden" });
  const cycles = await prisma.cycle.findMany({
    where: { groupId },
    include: { beneficiary: { select: publicUserSelect } },
    orderBy: { cycleNumber: "asc" },
  });
  return cycles.map((cycle) => ({
    ...cycle,
    beneficiary: sanitizeUser(cycle.beneficiary as UserLike),
  }));
});

app.post("/groups/:id/rotation/randomize", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const groupId = (req.params as { id: string }).id;
  const isAdmin = await ensureGroupAdmin(user.userId, groupId);
  if (!isAdmin) return res.status(403).send({ message: "Not authorized" });

  const members = await prisma.groupMember.findMany({
    where: { groupId },
    orderBy: { payoutOrder: "asc" },
  });
  const cycles = await prisma.cycle.findMany({
    where: { groupId },
    orderBy: { cycleNumber: "asc" },
  });
  const shuffled = shuffleFisherYates(members);

  await prisma.$transaction(
    cycles.map((cycle, idx) =>
      prisma.cycle.update({
        where: { id: cycle.id },
        data: { beneficiaryId: shuffled[idx % shuffled.length].userId },
      }),
    ),
  );

  await writeAuditLog(user.userId, "groups.rotation_randomize", "group", groupId);
  return res.send({ message: "Rotation randomized" });
});

app.post("/groups/:id/rotation/manual", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const parsed = manualRotationSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).send({ message: parsed.error.flatten() });
  }

  const groupId = (req.params as { id: string }).id;
  const isAdmin = await ensureGroupAdmin(user.userId, groupId);
  if (!isAdmin) return res.status(403).send({ message: "Not authorized" });

  const cycles = await prisma.cycle.findMany({
    where: { groupId },
    orderBy: { cycleNumber: "asc" },
  });
  if (parsed.data.beneficiaryOrder.length < cycles.length) {
    return res
      .status(400)
      .send({ message: "beneficiaryOrder list is shorter than cycle length" });
  }

  await prisma.$transaction(
    cycles.map((cycle, idx) =>
      prisma.cycle.update({
        where: { id: cycle.id },
        data: { beneficiaryId: parsed.data.beneficiaryOrder[idx] },
      }),
    ),
  );

  await writeAuditLog(user.userId, "groups.rotation_manual", "group", groupId);
  return res.send({ message: "Rotation updated manually" });
});

app.get("/groups/:id/cycles/current", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const groupId = (req.params as { id: string }).id;
  const allowed = await ensureGroupAccess(user.userId, groupId);
  if (!allowed) return res.status(403).send({ message: "Forbidden" });
  return getCurrentCycle(groupId);
});

app.get("/groups/:id/ledger", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const groupId = (req.params as { id: string }).id;
  const allowed = await ensureGroupAccess(user.userId, groupId);
  if (!allowed) return res.status(403).send({ message: "Forbidden" });

  const cycle = await getCurrentCycle(groupId);
  if (!cycle) return { members: [], cycle: null };

  const detailed = await prisma.cycle.findUnique({
    where: { id: cycle.id },
    include: {
      transactions: true,
      beneficiary: { select: publicUserSelect },
      group: {
        include: {
          members: { include: { user: { select: publicUserSelect } } },
        },
      },
    },
  });
  if (!detailed) return { members: [], cycle: null };

  const dueSoonThreshold = addDays(new Date(), 1).getTime();
  const now = Date.now();
  const states = detailed.group.members.map((member) => {
    const paid = detailed.transactions.find(
      (tx) => tx.payerId === member.userId && tx.status === TransactionStatus.success,
    );
    let statusColor: "gray" | "yellow" | "red" | "green" = "gray";
    if (paid) statusColor = "green";
    else if (detailed.dueDate.getTime() < now) statusColor = "red";
    else if (detailed.dueDate.getTime() <= dueSoonThreshold) statusColor = "yellow";
    return {
      userId: member.userId,
      fullName: member.user.fullName,
      avatarUrl: member.user.avatarUrl,
      statusColor,
      isBeneficiary: detailed.beneficiaryId === member.userId,
    };
  });

  return {
    cycle: {
      id: detailed.id,
      groupId: detailed.groupId,
      cycleNumber: detailed.cycleNumber,
      beneficiaryId: detailed.beneficiaryId,
      dueDate: detailed.dueDate,
      isCompleted: detailed.isCompleted,
      payoutStatus: detailed.payoutStatus,
      fundedAt: detailed.fundedAt,
      beneficiary: sanitizeUser(detailed.beneficiary as UserLike),
    },
    members: states,
  };
});

app.post("/payments/quote", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const parsed = initiatePaymentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).send({ message: parsed.error.flatten() });

  const group = await prisma.group.findUnique({ where: { id: parsed.data.groupId } });
  const cycle = await prisma.cycle.findUnique({ where: { id: parsed.data.cycleId } });
  if (!group || !cycle || cycle.groupId !== group.id) {
    return res.status(404).send({ message: "Group or cycle not found" });
  }
  const allowed = await ensureGroupAccess(user.userId, group.id);
  if (!allowed) return res.status(403).send({ message: "Forbidden" });

  const amount = group.contributionAmount;
  const fee = calculateFee(amount);
  return res.send({
    contribution: amount.toString(),
    serviceFee: fee.toString(),
    total: amount.add(fee).toString(),
  });
});

app.post("/payments/initiate", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const parsed = initiatePaymentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).send({ message: parsed.error.flatten() });

  const pinStepUp = req.headers["x-pin-step-up"];
  if (!validatePinStepUp(user.userId, pinStepUp)) {
    return res.status(403).send({ message: "PIN verification required before payment" });
  }

  const idempotencyKey = req.headers["x-idempotency-key"];
  if (typeof idempotencyKey !== "string" || idempotencyKey.length < 12) {
    return res.status(400).send({ message: "x-idempotency-key header is required" });
  }

  const isMember = await prisma.groupMember.findUnique({
    where: {
      groupId_userId: { groupId: parsed.data.groupId, userId: user.userId },
    },
  });
  if (!isMember) return res.status(403).send({ message: "Only group members can pay" });

  try {
    const result = await initiatePaystackPayment({
      userId: user.userId,
      groupId: parsed.data.groupId,
      cycleId: parsed.data.cycleId,
      idempotencyKey,
    });
    await writeAuditLog(
      user.userId,
      "payments.initiate",
      "transaction",
      result.transactionId,
    );
    return res.send(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "payment initiation failed";
    return res.status(409).send({ message });
  }
});

app.get("/payments/:reference/status", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const reference = (req.params as { reference: string }).reference;
  const tx = await prisma.transaction.findFirst({
    where: { gatewayReference: reference },
    include: { cycle: { include: { group: { include: { members: true } } } } },
  });
  if (!tx) return res.status(404).send({ message: "Transaction not found" });
  const allowed = tx.cycle.group.members.some((m) => m.userId === user.userId);
  if (!allowed && tx.payerId !== user.userId) {
    return res.status(403).send({ message: "Forbidden" });
  }

  if (tx.status === TransactionStatus.initiated) {
    await reconcileTransactionByReference(reference);
    const refreshed = await prisma.transaction.findUnique({ where: { id: tx.id } });
    return res.send({
      reference,
      status: refreshed?.status ?? tx.status,
      paidAt: refreshed?.paidAt ?? null,
    });
  }

  return res.send({
    reference,
    status: tx.status,
    paidAt: tx.paidAt,
  });
});

app.post("/payments/webhooks/paystack", async (req, res) => {
  const signature = req.headers["x-paystack-signature"];
  const raw = getRawPayload(req);
  if (typeof signature !== "string" || !signatureMatches(signature, raw, paystackWebhookSecret, "sha512")) {
    return res.status(401).send({ message: "Invalid webhook signature" });
  }

  const body = req.body as {
    event: string;
    data: { reference: string; status: string; amount?: number; transfer_code?: string };
  };

  if (body.event.startsWith("transfer.")) {
    const transferRef = body.data.reference;
    const success =
      body.event === "transfer.success" || body.data.status === "success";
    const eventId = `${body.event}:${transferRef}`;
    const result = await processTransferWebhookEvent(
      PaymentProvider.paystack,
      eventId,
      body as Prisma.InputJsonValue,
      transferRef,
      success,
      success ? undefined : body.data.status,
      requestMetrics,
    );
    return res.status(result.status).send(result.body);
  }

  const payload: WebhookPayload = {
    eventType: body.event,
    reference: body.data.reference,
    success: body.data.status === "success",
    amountPesewas: body.data.amount,
  };
  const eventId = `${body.event}:${body.data.reference}`;
  const result = await processChargeWebhookEvent(
    PaymentProvider.paystack,
    eventId,
    body as Prisma.InputJsonValue,
    payload,
    requestMetrics,
  );
  return res.status(result.status).send(result.body);
});

app.post("/payments/webhooks/hubtel", async (req, res) => {
  const signature = req.headers["x-hubtel-signature"];
  const raw = getRawPayload(req);
  if (typeof signature !== "string" || !signatureMatches(signature, raw, hubtelWebhookSecret, "sha256")) {
    return res.status(401).send({ message: "Invalid webhook signature" });
  }

  const body = req.body as {
    ClientReference: string;
    Status: string;
    ResponseCode?: string;
  };
  const payload: WebhookPayload = {
    eventType: "transaction_status",
    reference: body.ClientReference,
    success: body.Status.toLowerCase() === "success" || body.ResponseCode === "0000",
  };
  const eventId = `hubtel:${body.ClientReference}:${body.Status}`;
  const result = await processChargeWebhookEvent(
    PaymentProvider.hubtel,
    eventId,
    body as Prisma.InputJsonValue,
    payload,
    requestMetrics,
  );
  return res.status(result.status).send(result.body);
});

app.post("/payments/reconcile/stale", async (req, res) => {
  const internal = await internalGuard(req, res);
  if (!internal) return;

  const parsed = staleReconcileSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).send({ message: parsed.error.flatten() });
  const olderThanMinutes = parsed.data.olderThanMinutes ?? 10;
  const cutoff = getCurrentDateMinusMinutes(olderThanMinutes);

  const staleTransactions = await prisma.transaction.findMany({
    where: {
      status: TransactionStatus.initiated,
      createdAt: { lte: cutoff },
      provider: PaymentProvider.paystack,
    },
    take: 500,
  });

  let reconciled = 0;
  for (const tx of staleTransactions) {
    const outcome = await reconcileTransactionByReference(tx.gatewayReference);
    if (outcome !== "pending") reconciled += 1;
  }

  const stalePayouts = await prisma.payout.findMany({
    where: {
      status: "processing",
      createdAt: { lte: cutoff },
    },
    take: 200,
  });

  return res.send({
    reconciled,
    staleChecked: staleTransactions.length,
    stalePayouts: stalePayouts.length,
  });
});

app.get("/users/:id/score", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const userId = (req.params as { id: string }).id;
  if (user.userId !== userId) return res.status(403).send({ message: "Forbidden" });

  const record = await prisma.user.findUnique({
    where: { id: userId },
    select: { reliabilityScore: true },
  });
  if (!record) return res.status(404).send({ message: "User not found" });
  return record;
});

app.get("/users/:id/badges", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const userId = (req.params as { id: string }).id;
  if (user.userId !== userId) return res.status(403).send({ message: "Forbidden" });

  const badges = await prisma.userBadge.findMany({
    where: { userId },
    orderBy: { awardedAt: "asc" },
  });
  return res.send({ badges });
});

app.post("/internal/notifications/dispatch", async (req, res) => {
  const internal = await internalGuard(req, res);
  if (!internal) return;
  const parsed = internalDispatchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).send({ message: parsed.error.flatten() });

  const limit = parsed.data.limit ?? 100;
  const now = new Date();
  const jobs = await prisma.notificationJob.findMany({
    where: {
      status: "pending",
      scheduledFor: { lte: now },
    },
    orderBy: { scheduledFor: "asc" },
    take: limit,
  });
  let dispatched = 0;
  for (const job of jobs) {
    try {
      await dispatchNotificationJob(job);
      await prisma.notificationJob.update({
        where: { id: job.id },
        data: { status: "sent", sentAt: new Date() },
      });
      dispatched += 1;
    } catch {
      await prisma.notificationJob.update({
        where: { id: job.id },
        data: { status: "failed" },
      });
    }
  }
  return res.send({ dispatched });
});

app.post("/compliance/consent", async (req, res) => {
  const user = await authGuard(req, res);
  if (!user) return;
  const parsed = consentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).send({ message: parsed.error.flatten() });

  const consent = await prisma.userConsent.create({
    data: {
      userId: user.userId,
      policyVersion: parsed.data.policyVersion,
      ipAddress: req.ip,
    },
  });
  await writeAuditLog(user.userId, "compliance.consent", "user_consent", consent.id);
  return res.send(consent);
});

app.get("/compliance/aml/flags", async (req, res) => {
  const internal = await internalGuard(req, res);
  if (!internal) return;
  return prisma.amlFlag.findMany({
    where: { status: "pending" },
    include: { transaction: true, user: true },
    orderBy: { createdAt: "desc" },
  });
});

app.post("/compliance/aml/flags/:id/review", async (req, res) => {
  const internal = await internalGuard(req, res);
  if (!internal) return;
  const parsed = amlReviewSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).send({ message: parsed.error.flatten() });

  const id = (req.params as { id: string }).id;
  const updated = await prisma.amlFlag.update({
    where: { id },
    data: { status: parsed.data.status, reviewedAt: new Date() },
  });
  return res.send(updated);
});

if (process.env.NODE_ENV !== "test") {
  const port = Number(process.env.PORT ?? "4000");
  app
    .listen({ port, host: "0.0.0.0" })
    .then(() => {
      app.log.info(`API listening on ${port}`);
    })
    .catch((err) => {
      app.log.error(err);
      process.exit(1);
    });
}
