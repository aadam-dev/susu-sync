import { NativeStackScreenProps } from "@react-navigation/native-stack";
import React from "react";
import { StyleSheet, Text } from "react-native";
import { Button } from "../components/Button";
import { Screen } from "../components/Screen";
import { TextField } from "../components/TextField";
import { joinGroup } from "../lib/api";
import { AppStackParams } from "../navigation/types";
import { useSession } from "../store/session";
import { colors, typography } from "../theme/tokens";

type Props = NativeStackScreenProps<AppStackParams, "JoinGroup">;

export function JoinGroupScreen({ navigation, route }: Props): React.JSX.Element {
  const token = useSession((s) => s.token)!;
  const [tokenInput, setTokenInput] = React.useState(route.params.token ?? "");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (route.params.token) setTokenInput(route.params.token);
  }, [route.params.token]);

  return (
    <Screen scroll>
      <Text style={styles.title}>Join a group</Text>
      <TextField
        label="Invite token"
        value={tokenInput}
        onChangeText={setTokenInput}
        autoCapitalize="none"
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        label="Join group"
        loading={loading}
        onPress={async () => {
          setLoading(true);
          setError(null);
          try {
            const raw = tokenInput.includes("/join/") ? tokenInput.split("/join/").pop()! : tokenInput;
            await joinGroup(token, raw);
            navigation.popToTop();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Join failed");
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
