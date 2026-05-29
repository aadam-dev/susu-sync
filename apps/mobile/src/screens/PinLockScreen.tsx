import { NativeStackScreenProps } from "@react-navigation/native-stack";
import React from "react";
import { StyleSheet, Text } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { Button } from "../components/Button";
import { OtpInput } from "../components/OtpInput";
import { Screen } from "../components/Screen";
import { verifyPin } from "../lib/api";
import { AppStackParams } from "../navigation/types";
import { useSession } from "../store/session";
import { colors, typography } from "../theme/tokens";

type Props = NativeStackScreenProps<AppStackParams, "PinLock">;

export function PinLockScreen({ navigation }: Props): React.JSX.Element {
  const token = useSession((s) => s.token)!;
  const user = useSession((s) => s.user)!;
  const setPinStepUp = useSession((s) => s.setPinStepUp);
  const setLocked = useSession((s) => s.setLocked);
  const [pin, setPin] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (user.biometricEnabled) {
      void LocalAuthentication.authenticateAsync({
        promptMessage: "Unlock SusuSync",
      }).then((result) => {
        if (result.success) {
          setLocked(false);
          navigation.goBack();
        }
      });
    }
  }, [navigation, setLocked, user.biometricEnabled]);

  return (
    <Screen scroll>
      <Text style={styles.title}>Enter PIN to continue</Text>
      <OtpInput value={pin} onChange={setPin} length={4} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        label="Unlock"
        loading={loading}
        disabled={pin.length < 4}
        onPress={async () => {
          setLoading(true);
          setError(null);
          try {
            const { pinStepUpToken } = await verifyPin(token, pin);
            setPinStepUp(pinStepUpToken);
            setLocked(false);
            navigation.goBack();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Invalid PIN");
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
  error: { color: colors.danger },
});
