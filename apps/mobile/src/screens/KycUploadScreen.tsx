import { NativeStackScreenProps } from "@react-navigation/native-stack";
import React from "react";
import { StyleSheet, Text } from "react-native";
import { Button } from "../components/Button";
import { Screen } from "../components/Screen";
import { TextField } from "../components/TextField";
import { uploadKyc } from "../lib/api";
import { AppStackParams } from "../navigation/types";
import { useSession } from "../store/session";
import { colors, typography } from "../theme/tokens";

type Props = NativeStackScreenProps<AppStackParams, "KycUpload">;

export function KycUploadScreen({ navigation }: Props): React.JSX.Element {
  const token = useSession((s) => s.token)!;
  const [idType, setIdType] = React.useState("ghana_card");
  const [idNumber, setIdNumber] = React.useState("");
  const [documentUrl, setDocumentUrl] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);

  return (
    <Screen scroll>
      <Text style={styles.title}>KYC verification</Text>
      <Text style={styles.subtitle}>
        Required for groups with contributions above GHS 500. Upload your ID to secure storage and paste the HTTPS URL here.
      </Text>
      <TextField label="ID type" value={idType} onChangeText={setIdType} />
      <TextField label="ID number" value={idNumber} onChangeText={setIdNumber} />
      <TextField
        label="Document URL (https)"
        value={documentUrl}
        onChangeText={setDocumentUrl}
        autoCapitalize="none"
      />
      {message ? <Text style={styles.ok}>{message}</Text> : null}
      <Button
        label="Submit for review"
        loading={loading}
        onPress={async () => {
          setLoading(true);
          try {
            await uploadKyc(token, { idType, idNumber, documentUrl });
            setMessage("Submitted. We'll review within 24 hours.");
            setTimeout(() => navigation.goBack(), 1500);
          } catch (err) {
            setMessage(err instanceof Error ? err.message : "Upload failed");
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
  subtitle: { color: colors.slate500, marginBottom: 8 },
  ok: { color: colors.success },
});
