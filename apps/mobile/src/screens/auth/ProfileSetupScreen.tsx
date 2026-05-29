import { NativeStackScreenProps } from "@react-navigation/native-stack";
import React from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { Button } from "../../components/Button";
import { Screen } from "../../components/Screen";
import { TextField } from "../../components/TextField";
import { updateProfile } from "../../lib/api";
import { AuthStackParams } from "../../navigation/types";
import { useSession } from "../../store/session";
import { colors, typography } from "../../theme/tokens";

type Props = NativeStackScreenProps<AuthStackParams, "ProfileSetup">;
const networks = ["mtn", "vodafone", "airteltigo"] as const;

export function ProfileSetupScreen({ navigation }: Props): React.JSX.Element {
  const token = useSession((s) => s.token)!;
  const setSession = useSession((s) => s.setSession);
  const user = useSession((s) => s.user)!;
  const [fullName, setFullName] = React.useState(user.fullName === "New User" ? "" : user.fullName);
  const [email, setEmail] = React.useState(user.email ?? "");
  const [momoNumber, setMomoNumber] = React.useState(user.momoNumber ?? "");
  const [network, setNetwork] = React.useState<(typeof networks)[number]>(
    (user.momoNetwork as (typeof networks)[number]) ?? "mtn",
  );
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  return (
    <Screen scroll>
      <Text style={styles.title}>Set up your profile</Text>
      <TextField label="Full name" value={fullName} onChangeText={setFullName} />
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
      />
      <TextField label="MoMo number" value={momoNumber} onChangeText={setMomoNumber} keyboardType="phone-pad" />
      <Text style={styles.label}>MoMo network</Text>
      {networks.map((n) => (
        <Pressable
          key={n}
          style={[styles.chip, network === n && styles.chipActive]}
          onPress={() => setNetwork(n)}
        >
          <Text style={network === n ? styles.chipTextActive : styles.chipText}>{n}</Text>
        </Pressable>
      ))}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        label="Continue"
        loading={loading}
        onPress={async () => {
          setLoading(true);
          setError(null);
          try {
            const updated = await updateProfile(token, {
              fullName,
              email: email || undefined,
              momoNumber,
              momoNetwork: network,
            });
            await setSession(token, updated);
            navigation.replace("PinSetup");
          } catch (err) {
            setError(err instanceof Error ? err.message : "Update failed");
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
  label: { ...typography.caption, color: colors.slate700 },
  chip: {
    padding: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.slate200,
    alignSelf: "flex-start",
    marginRight: 8,
  },
  chipActive: { backgroundColor: colors.indigo800, borderColor: colors.indigo800 },
  chipText: { color: colors.slate700, textTransform: "capitalize" },
  chipTextActive: { color: colors.white, textTransform: "capitalize", fontWeight: "700" },
  error: { color: colors.danger },
});
