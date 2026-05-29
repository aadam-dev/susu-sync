import { NativeStackScreenProps } from "@react-navigation/native-stack";
import React from "react";
import { StyleSheet, Text } from "react-native";
import { Button } from "../components/Button";
import { Screen } from "../components/Screen";
import { TextField } from "../components/TextField";
import { createGroup } from "../lib/api";
import { AppTabParams } from "../navigation/types";
import { useSession } from "../store/session";
import { colors, typography } from "../theme/tokens";

type Props = NativeStackScreenProps<AppTabParams, "CreateGroup">;

export function CreateGroupScreen({ navigation }: Props): React.JSX.Element {
  const token = useSession((s) => s.token)!;
  const [name, setName] = React.useState("");
  const [amount, setAmount] = React.useState("100");
  const [frequency, setFrequency] = React.useState<"weekly" | "monthly">("monthly");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  return (
    <Screen scroll>
      <Text style={styles.title}>Create a Susu group</Text>
      <TextField label="Group name" value={name} onChangeText={setName} />
      <TextField
        label="Contribution (GHS)"
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
      />
      <Button
        label={frequency === "weekly" ? "Frequency: Weekly" : "Frequency: Monthly"}
        variant="ghost"
        onPress={() => setFrequency(frequency === "weekly" ? "monthly" : "weekly")}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        label="Create group"
        loading={loading}
        onPress={async () => {
          setLoading(true);
          setError(null);
          try {
            await createGroup(token, {
              name,
              contributionAmount: Number(amount),
              frequency,
              startDate: new Date().toISOString(),
            });
            navigation.navigate("Home");
          } catch (err) {
            setError(err instanceof Error ? err.message : "Create failed");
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
