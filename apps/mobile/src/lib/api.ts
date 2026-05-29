import type { SessionUser } from "../store/session";

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000";

type HttpMethod = "GET" | "POST" | "PATCH";
type ApiOptions = {
  method?: HttpMethod;
  token?: string;
  pinStepUp?: string;
  body?: unknown;
  headers?: Record<string, string>;
};

type ApiResponse<T> = { data: T; status: number };

async function request<T>(path: string, options: ApiOptions = {}): Promise<ApiResponse<T>> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...options.headers,
  };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.pinStepUp) headers["x-pin-step-up"] = options.pinStepUp;

  const response = await fetch(`${API_URL}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const text = await response.text();
  const data = text ? (JSON.parse(text) as T) : ({} as T);
  if (!response.ok) {
    const message =
      typeof data === "object" && data && "message" in data
        ? String((data as { message: string }).message)
        : `Request failed (${response.status})`;
    throw new Error(message);
  }
  return { data, status: response.status };
}

export async function requestOtp(phoneNumber: string): Promise<void> {
  await request("/auth/request-otp", { method: "POST", body: { phoneNumber } });
}

export async function verifyOtp(
  phoneNumber: string,
  otp: string,
): Promise<{ token: string; user: SessionUser }> {
  const { data } = await request<{ token: string; user: SessionUser }>(
    "/auth/verify-otp",
    { method: "POST", body: { phoneNumber, otp } },
  );
  return data;
}

export async function setPin(token: string, pin: string): Promise<void> {
  await request("/auth/set-pin", { method: "POST", token, body: { pin } });
}

export async function verifyPin(
  token: string,
  pin: string,
): Promise<{ pinStepUpToken: string }> {
  const { data } = await request<{ pinStepUpToken: string }>("/auth/verify-pin", {
    method: "POST",
    token,
    body: { pin },
  });
  return data;
}

export async function enableBiometric(token: string): Promise<void> {
  await request("/auth/biometric/enable", { method: "POST", token });
}

export async function updateProfile(
  token: string,
  body: {
    fullName?: string;
    email?: string;
    momoNumber?: string;
    momoNetwork?: "mtn" | "vodafone" | "airteltigo";
  },
): Promise<SessionUser> {
  const { data } = await request<SessionUser>("/users/me", {
    method: "PATCH",
    token,
    body,
  });
  return data;
}

export async function getMe(token: string): Promise<SessionUser> {
  const { data } = await request<SessionUser>("/users/me", { token });
  return data;
}

export type GroupSummary = {
  id: string;
  name: string;
  contributionAmount: string;
  cycles: Array<{ id: string; cycleNumber: number }>;
};

export async function listGroups(token: string): Promise<GroupSummary[]> {
  const { data } = await request<{ groups: GroupSummary[] }>("/groups", { token });
  return data.groups;
}

export async function createGroup(
  token: string,
  body: {
    name: string;
    contributionAmount: number;
    frequency: "weekly" | "monthly";
    startDate: string;
    memberUserIds?: string[];
  },
): Promise<{ id: string }> {
  const { data } = await request<{ id: string }>("/groups", {
    method: "POST",
    token,
    body,
  });
  return data;
}

export async function createInvite(token: string, groupId: string): Promise<string> {
  const { data } = await request<{ inviteLink: string }>(`/groups/${groupId}/invite`, {
    method: "POST",
    token,
  });
  return data.inviteLink;
}

export async function joinGroup(token: string, inviteToken: string): Promise<void> {
  await request(`/groups/join/${inviteToken}`, { method: "POST", token });
}

export type CurrentCycle = {
  id: string;
  dueDate: string;
  beneficiary: { id: string; fullName: string };
};

export async function getCurrentCycle(
  token: string,
  groupId: string,
): Promise<CurrentCycle | null> {
  const { data } = await request<CurrentCycle | null>(
    `/groups/${groupId}/cycles/current`,
    { token },
  );
  return data;
}

export type LedgerEntry = {
  userId: string;
  fullName: string;
  statusColor: "gray" | "yellow" | "red" | "green";
  isBeneficiary: boolean;
};

export async function getLedger(
  token: string,
  groupId: string,
): Promise<{ members: LedgerEntry[] }> {
  const { data } = await request<{ members: LedgerEntry[] }>(
    `/groups/${groupId}/ledger`,
    { token },
  );
  return data;
}

export async function getPaymentQuote(
  token: string,
  groupId: string,
  cycleId: string,
): Promise<{ total: string; contribution: string; serviceFee: string }> {
  const { data } = await request<{
    total: string;
    contribution: string;
    serviceFee: string;
  }>("/payments/quote", {
    method: "POST",
    token,
    body: { groupId, cycleId },
  });
  return data;
}

export async function initiatePayment(
  token: string,
  pinStepUp: string,
  groupId: string,
  cycleId: string,
  idempotencyKey: string,
): Promise<{
  gatewayReference?: string;
  authorizationUrl?: string;
  displayText?: string;
  message: string;
}> {
  const { data } = await request<{
    gatewayReference?: string;
    authorizationUrl?: string;
    displayText?: string;
    message: string;
  }>("/payments/initiate", {
    method: "POST",
    token,
    pinStepUp,
    headers: { "x-idempotency-key": idempotencyKey },
    body: { groupId, cycleId },
  });
  return data;
}

export async function getPaymentStatus(
  token: string,
  reference: string,
): Promise<{ status: string; paidAt: string | null }> {
  const { data } = await request<{ status: string; paidAt: string | null }>(
    `/payments/${reference}/status`,
    { token },
  );
  return data;
}

export async function uploadKyc(
  token: string,
  body: { idType: string; idNumber: string; documentUrl: string },
): Promise<void> {
  await request("/kyc/upload-id", { method: "POST", token, body });
}

export async function getScore(token: string, userId: string): Promise<number> {
  const { data } = await request<{ reliabilityScore: number }>(
    `/users/${userId}/score`,
    { token },
  );
  return data.reliabilityScore;
}

export async function getBadges(
  token: string,
  userId: string,
): Promise<Array<{ badgeType: string }>> {
  const { data } = await request<{ badges: Array<{ badgeType: string }> }>(
    `/users/${userId}/badges`,
    { token },
  );
  return data.badges;
}
