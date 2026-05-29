import { NativeStackScreenProps } from "@react-navigation/native-stack";
import React from "react";
import { StyleSheet, Text } from "react-native";
import { Button } from "../components/Button";
import { Screen } from "../components/Screen";
import { AppStackParams } from "../navigation/types";
import { useSession } from "../store/session";
import { colors, typography } from "../theme/tokens";

type Props = NativeStackScreenProps<AppStackParams, "Settings">;

export function SettingsScreen({ navigation }: Props): React.JSX.Element {
  const user = useSession((s) => s.user);
  const logout = useSession((s) => s.logout);

  return (
    <Screen scroll>
      <Text style={styles.title}>Settings</Text>
      <Text style={styles.row}>Phone: {user?.phoneNumber}</Text>
      <Text style={styles.row}>MoMo: {user?.momoNumber ?? "Not set"}</Text>
      <Button label="Back" variant="ghost" onPress={() => navigation.goBack()} />
      <Button
        label="Sign out"
        variant="danger"
        onPress={async () => {
          await logout();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title, color: colors.slate900 },
  row: { color: colors.slate700, marginBottom: 8 },
});
