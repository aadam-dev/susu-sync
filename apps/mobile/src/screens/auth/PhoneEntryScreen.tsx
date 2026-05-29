import { NativeStackScreenProps } from "@react-navigation/native-stack";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { Screen } from "../../components/Screen";
import { TextField } from "../../components/TextField";
import { requestOtp } from "../../lib/api";
import { AuthStackParams } from "../../navigation/types";
import { colors, spacing, typography } from "../../theme/tokens";

type Props = NativeStackScreenProps<AuthStackParams, "PhoneEntry">;

export function PhoneEntryScreen({ navigation }: Props): React.JSX.Element {
  const [phone, setPhone] = React.useState("+233");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  return (
    <Screen scroll>
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>SusuSync</Text>
        <Text style={styles.title}>Save together, grow together</Text>
        <Text style={styles.subtitle}>Enter your Ghana phone number to continue.</Text>
      </View>
      <TextField
        label="Phone number"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        autoComplete="tel"
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        label={loading ? "Sending..." : "Continue"}
        loading={loading}
        onPress={async () => {
          setLoading(true);
          setError(null);
          try {
            await requestOtp(phone);
            navigation.navigate("Otp", { phoneNumber: phone });
          } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to send OTP");
          } finally {
            setLoading(false);
          }
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.indigo900,
    borderRadius: 20,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  eyebrow: { color: colors.gold400, ...typography.caption, letterSpacing: 1 },
  title: { color: colors.white, ...typography.hero },
  subtitle: { color: colors.slate200, ...typography.body },
  error: { color: colors.danger },
});
