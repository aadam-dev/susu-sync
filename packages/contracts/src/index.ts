import { z } from "zod";

export const otpRequestSchema = z.object({
  phoneNumber: z.string().min(10),
});

export const otpVerifySchema = z.object({
  phoneNumber: z.string().min(10),
  otp: z.string().length(6),
});

export const setPinSchema = z.object({
  pin: z.string().regex(/^\d{4}$/),
});

export const verifyPinSchema = z.object({
  pin: z.string().regex(/^\d{4}$/),
});

export const updateProfileSchema = z.object({
  fullName: z.string().min(2).optional(),
  email: z.string().email().optional(),
});

export const momoNetworkSchema = z.enum(["mtn", "vodafone", "airteltigo"]);

export const setMomoWalletSchema = z.object({
  momoNumber: z.string().min(10),
  momoNetwork: momoNetworkSchema,
});

export const createGroupSchema = z.object({
  name: z.string().min(2),
  contributionAmount: z.number().positive(),
  frequency: z.enum(["weekly", "monthly"]),
  startDate: z.string(),
  memberUserIds: z.array(z.string().cuid()).optional(),
});

export const initiatePaymentSchema = z.object({
  groupId: z.string().cuid(),
  cycleId: z.string().cuid(),
});

export const kycUploadSchema = z.object({
  idType: z.string().min(2),
  idNumber: z.string().min(4),
  documentUrl: z.string().url().startsWith("https://"),
});

export const consentSchema = z.object({
  policyVersion: z.string().min(1),
});

export const amlReviewSchema = z.object({
  status: z.enum(["reviewed", "escalated"]),
});

export const manualRotationSchema = z.object({
  beneficiaryOrder: z.array(z.string().cuid()).min(1),
});

export const internalDispatchSchema = z.object({
  limit: z.number().int().positive().max(500).optional(),
});

export const staleReconcileSchema = z.object({
  olderThanMinutes: z.number().int().min(1).max(1440).optional(),
});

export const registerDeviceSchema = z.object({
  token: z.string().min(10),
  platform: z.enum(["ios", "android"]),
});

export const paymentQuoteResponseSchema = z.object({
  contribution: z.string(),
  serviceFee: z.string(),
  total: z.string(),
});

export const paymentInitiateResponseSchema = z.object({
  transactionId: z.string().optional(),
  gatewayReference: z.string().optional(),
  provider: z.enum(["paystack", "hubtel"]),
  reused: z.boolean().optional(),
  authorizationUrl: z.string().optional(),
  accessCode: z.string().optional(),
  channel: z.string().optional(),
  displayText: z.string().optional(),
  message: z.string(),
});

export const sanitizedUserSchema = z.object({
  id: z.string(),
  phoneNumber: z.string(),
  email: z.string().nullable().optional(),
  fullName: z.string(),
  reliabilityScore: z.number(),
  kycStatus: z.string(),
  avatarUrl: z.string().nullable().optional(),
  biometricEnabled: z.boolean(),
  momoNumber: z.string().nullable().optional(),
  momoNetwork: momoNetworkSchema.nullable().optional(),
  pinSet: z.boolean(),
});

export type OtpRequestInput = z.infer<typeof otpRequestSchema>;
export type OtpVerifyInput = z.infer<typeof otpVerifySchema>;
export type SetPinInput = z.infer<typeof setPinSchema>;
export type VerifyPinInput = z.infer<typeof verifyPinSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type SetMomoWalletInput = z.infer<typeof setMomoWalletSchema>;
export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type InitiatePaymentInput = z.infer<typeof initiatePaymentSchema>;
export type KycUploadInput = z.infer<typeof kycUploadSchema>;
export type RegisterDeviceInput = z.infer<typeof registerDeviceSchema>;
