import { NativeStackScreenProps } from "@react-navigation/native-stack";
import React from "react";
import { StyleSheet, Text } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { Button } from "../../components/Button";
import { Screen } from "../../components/Screen";
import { enableBiometric } from "../../lib/api";
import { AuthStackParams } from "../../navigation/types";
import { useSession } from "../../store/session";
import { getMe } from "../../lib/api";
import { colors, typography } from "../../theme/tokens";

type Props = NativeStackScreenProps<AuthStackParams, "BiometricPrompt">;

export function BiometricPromptScreen({ navigation }: Props): React.JSX.Element {
  const token = useSession((s) => s.token)!;
  const setSession = useSession((s) => s.setSession);
  const setLocked = useSession((s) => s.setLocked);
  const setOnboardingComplete = useSession((s) => s.setOnboardingComplete);

  async function finish(): Promise<void> {
    await setOnboardingComplete(true);
    setLocked(false);
  }

  return (
    <Screen scroll>
      <Text style={styles.title}>Enable Face ID / Fingerprint?</Text>
      <Text style={styles.subtitle}>Unlock SusuSync faster on this device.</Text>
      <Button
        label="Enable biometrics"
        onPress={async () => {
          const supported = await LocalAuthentication.hasHardwareAsync();
          if (supported) {
            const result = await LocalAuthentication.authenticateAsync({
              promptMessage: "Enable biometric unlock",
            });
            if (result.success) {
              await enableBiometric(token);
              const user = await getMe(token);
              await setSession(token, user);
            }
          }
          await finish();
        }}
      />
      <Button label="Skip for now" variant="ghost" onPress={() => void finish()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title, color: colors.slate900 },
  subtitle: { ...typography.body, color: colors.slate500 },
});
