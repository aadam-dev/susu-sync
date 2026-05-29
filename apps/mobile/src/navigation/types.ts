export type AuthStackParams = {
  PhoneEntry: undefined;
  Otp: { phoneNumber: string };
  ProfileSetup: undefined;
  PinSetup: undefined;
  BiometricPrompt: undefined;
};

export type AppTabParams = {
  Home: undefined;
  CreateGroup: undefined;
  Profile: undefined;
};

export type AppStackParams = {
  Tabs: undefined;
  Ledger: { groupId: string; groupName?: string };
  Payment: { groupId: string; cycleId: string };
  PaymentSuccess: { reference: string; amount: string };
  Invite: { groupId: string; groupName: string };
  JoinGroup: { token?: string };
  KycUpload: undefined;
  PinLock: undefined;
  Settings: undefined;
};
