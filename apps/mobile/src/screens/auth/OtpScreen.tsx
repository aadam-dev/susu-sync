import { NativeStackScreenProps } from "@react-navigation/native-stack";
import React from "react";
import { StyleSheet, Text } from "react-native";
import { Button } from "../../components/Button";
import { OtpInput } from "../../components/OtpInput";
import { Screen } from "../../components/Screen";
import { verifyOtp } from "../../lib/api";
import { AuthStackParams } from "../../navigation/types";
import { useSession } from "../../store/session";
import { colors, typography } from "../../theme/tokens";

type Props = NativeStackScreenProps<AuthStackParams, "Otp">;

export function OtpScreen({ navigation, route }: Props): React.JSX.Element {
  const { phoneNumber } = route.params;
  const [otp, setOtp] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const setSession = useSession((s) => s.setSession);

  return (
    <Screen scroll>
      <Text style={styles.title}>Enter verification code</Text>
      <Text style={styles.subtitle}>Sent to {phoneNumber}</Text>
      <OtpInput value={otp} onChange={setOtp} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        label="Verify"
        loading={loading}
        disabled={otp.length < 6}
        onPress={async () => {
          setLoading(true);
          setError(null);
          try {
            const result = await verifyOtp(phoneNumber, otp);
            await setSession(result.token, result.user);
            if (!result.user.fullName || result.user.fullName === "New User") {
              navigation.navigate("ProfileSetup");
            } else if (!result.user.pinSet) {
              navigation.navigate("PinSetup");
            } else {
              const complete = useSession.getState();
              await complete.setOnboardingComplete(true);
            }
          } catch (err) {
            setError(err instanceof Error ? err.message : "Invalid OTP");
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
  error: { color: colors.danger },
});
