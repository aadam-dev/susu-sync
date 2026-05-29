import { NativeStackScreenProps } from "@react-navigation/native-stack";
import React from "react";
import { Share, StyleSheet, Text } from "react-native";
import { Button } from "../components/Button";
import { Screen } from "../components/Screen";
import { createInvite } from "../lib/api";
import { AppStackParams } from "../navigation/types";
import { useSession } from "../store/session";
import { colors, typography } from "../theme/tokens";

type Props = NativeStackScreenProps<AppStackParams, "Invite">;

export function InviteScreen({ route }: Props): React.JSX.Element {
  const { groupId, groupName } = route.params;
  const token = useSession((s) => s.token)!;
  const [link, setLink] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  return (
    <Screen scroll>
      <Text style={styles.title}>Invite to {groupName}</Text>
      <Text style={styles.subtitle}>Share this link so members can join your Susu.</Text>
      {link ? <Text style={styles.link}>{link}</Text> : null}
      <Button
        label={loading ? "Generating..." : "Generate invite link"}
        loading={loading}
        onPress={async () => {
          setLoading(true);
          try {
            const inviteLink = await createInvite(token, groupId);
            setLink(inviteLink);
          } finally {
            setLoading(false);
          }
        }}
      />
      {link ? (
        <Button
          label="Share link"
          variant="secondary"
          onPress={() => void Share.share({ message: `Join my Susu on SusuSync: ${link}` })}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title, color: colors.slate900 },
  subtitle: { color: colors.slate500 },
  link: { color: colors.blue600, fontSize: 12 },
});
