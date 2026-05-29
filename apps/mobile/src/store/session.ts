import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

export type SessionUser = {
  id: string;
  phoneNumber: string;
  fullName: string;
  email?: string | null;
  pinSet: boolean;
  biometricEnabled: boolean;
  momoNumber?: string | null;
  momoNetwork?: string | null;
};

type SessionState = {
  token: string | null;
  pinStepUpToken: string | null;
  user: SessionUser | null;
  isLocked: boolean;
  onboardingComplete: boolean;
  hydrated: boolean;
  setSession: (token: string, user: SessionUser) => Promise<void>;
  setOnboardingComplete: (complete: boolean) => Promise<void>;
  setPinStepUp: (token: string | null) => void;
  setLocked: (locked: boolean) => void;
  hydrate: () => Promise<void>;
  logout: () => Promise<void>;
};

export const useSession = create<SessionState>((set) => ({
  token: null,
  pinStepUpToken: null,
  user: null,
  isLocked: false,
  onboardingComplete: false,
  hydrated: false,
  setSession: async (token, user) => {
    await SecureStore.setItemAsync("auth_token", token);
    await SecureStore.setItemAsync("user_id", user.id);
    await SecureStore.setItemAsync("user_json", JSON.stringify(user));
    const onboardingDone = await SecureStore.getItemAsync("onboarding_complete");
    set({
      token,
      user,
      isLocked: false,
      onboardingComplete: onboardingDone === "true" || user.pinSet,
    });
  },
  setOnboardingComplete: async (complete) => {
    await SecureStore.setItemAsync("onboarding_complete", complete ? "true" : "false");
    set({ onboardingComplete: complete });
  },
  setPinStepUp: (pinStepUpToken) => set({ pinStepUpToken }),
  setLocked: (isLocked) => set({ isLocked }),
  hydrate: async () => {
    const token = await SecureStore.getItemAsync("auth_token");
    const userJson = await SecureStore.getItemAsync("user_json");
    const onboardingDone = await SecureStore.getItemAsync("onboarding_complete");
    const user = userJson ? (JSON.parse(userJson) as SessionUser) : null;
    set({
      token,
      user,
      hydrated: true,
      onboardingComplete: onboardingDone === "true" || Boolean(user?.pinSet),
      isLocked: Boolean(token && user?.pinSet && onboardingDone === "true"),
    });
  },
  logout: async () => {
    await SecureStore.deleteItemAsync("auth_token");
    await SecureStore.deleteItemAsync("user_id");
    await SecureStore.deleteItemAsync("user_json");
    await SecureStore.deleteItemAsync("pin_step_up");
    await SecureStore.deleteItemAsync("onboarding_complete");
    set({
      token: null,
      user: null,
      pinStepUpToken: null,
      isLocked: false,
      onboardingComplete: false,
    });
  },
}));
