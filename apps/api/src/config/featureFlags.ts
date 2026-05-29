export type FeatureFlags = {
  pilotRegionGhanaOnly: boolean;
  providerFallbackEnabled: boolean;
  smsFallbackEnabled: boolean;
  gamificationCelebrationsEnabled: boolean;
  strictKycGateEnabled: boolean;
};

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return value === "true";
}

export const featureFlags: FeatureFlags = {
  pilotRegionGhanaOnly: parseBoolean(process.env.FLAG_PILOT_REGION_GHANA_ONLY, true),
  providerFallbackEnabled: parseBoolean(process.env.FLAG_PROVIDER_FALLBACK_ENABLED, false),
  smsFallbackEnabled: parseBoolean(process.env.FLAG_SMS_FALLBACK_ENABLED, true),
  gamificationCelebrationsEnabled: parseBoolean(process.env.FLAG_GAMIFICATION_CELEBRATIONS_ENABLED, true),
  strictKycGateEnabled: parseBoolean(process.env.FLAG_STRICT_KYC_GATE_ENABLED, true),
};
