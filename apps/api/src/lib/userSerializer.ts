import type { User } from "@prisma/client";

export type SanitizedUser = {
  id: string;
  phoneNumber: string;
  email: string | null;
  fullName: string;
  reliabilityScore: number;
  kycStatus: string;
  avatarUrl: string | null;
  biometricEnabled: boolean;
  momoNumber: string | null;
  momoNetwork: string | null;
  pinSet: boolean;
};

export const publicUserSelect = {
  id: true,
  phoneNumber: true,
  email: true,
  fullName: true,
  reliabilityScore: true,
  kycStatus: true,
  avatarUrl: true,
  biometricEnabled: true,
  momoNumber: true,
  momoNetwork: true,
  createdAt: true,
  updatedAt: true,
} as const;

export type UserLike = Pick<
  User,
  | "id"
  | "phoneNumber"
  | "email"
  | "fullName"
  | "reliabilityScore"
  | "kycStatus"
  | "avatarUrl"
  | "biometricEnabled"
  | "momoNumber"
  | "momoNetwork"
> & { pinHash?: string | null };

export function sanitizeUser(user: UserLike): SanitizedUser {
  return {
    id: user.id,
    phoneNumber: user.phoneNumber,
    email: user.email,
    fullName: user.fullName,
    reliabilityScore: user.reliabilityScore,
    kycStatus: user.kycStatus,
    avatarUrl: user.avatarUrl,
    biometricEnabled: user.biometricEnabled,
    momoNumber: user.momoNumber,
    momoNetwork: user.momoNetwork,
    pinSet: Boolean(user.pinHash),
  };
}
