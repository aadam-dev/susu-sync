import { NativeStackScreenProps } from "@react-navigation/native-stack";
import React from "react";
import { StyleSheet, Text } from "react-native";
import { Button } from "../../components/Button";
import { OtpInput } from "../../components/OtpInput";
import { Screen } from "../../components/Screen";
import { setPin } from "../../lib/api";
import { AuthStackParams } from "../../navigation/types";
import { useSession } from "../../store/session";
import { getMe } from "../../lib/api";
import { colors, typography } from "../../theme/tokens";

type Props = NativeStackScreenProps<AuthStackParams, "PinSetup">;

export function PinSetupScreen({ navigation }: Props): React.JSX.Element {
  const token = useSession((s) => s.token)!;
  const setSession = useSession((s) => s.setSession);
  const [pin, setPinValue] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  return (
    <Screen scroll>
      <Text style={styles.title}>Create your 4-digit PIN</Text>
      <Text style={styles.subtitle}>You'll use this to authorize payments.</Text>
      <Text style={styles.label}>PIN</Text>
      <OtpInput value={pin} onChange={setPinValue} length={4} />
      <Text style={styles.label}>Confirm PIN</Text>
      <OtpInput value={confirm} onChange={setConfirm} length={4} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        label="Save PIN"
        loading={loading}
        disabled={pin.length < 4 || pin !== confirm}
        onPress={async () => {
          setLoading(true);
          setError(null);
          try {
            await setPin(token, pin);
            const user = await getMe(token);
            await setSession(token, user);
            navigation.replace("BiometricPrompt");
          } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to set PIN");
          } finally {
            setLoading(false);
          }
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title, color: colors.slate900 },
  subtitle: { ...typography.body, color: colors.slate500 },
  label: { ...typography.caption, color: colors.slate700 },
  error: { color: colors.danger },
});
