import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import * as WebBrowser from "expo-web-browser";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { MoneyText } from "../components/MoneyText";
import { Screen } from "../components/Screen";
import {
  getPaymentQuote,
  getPaymentStatus,
  initiatePayment,
} from "../lib/api";
import { AppStackParams } from "../navigation/types";
import { useSession } from "../store/session";
import { colors, typography } from "../theme/tokens";

type Props = NativeStackScreenProps<AppStackParams, "Payment">;

export function PaymentScreen({ navigation, route }: Props): React.JSX.Element {
  const { groupId, cycleId } = route.params;
  const token = useSession((s) => s.token)!;
  const pinStepUp = useSession((s) => s.pinStepUpToken)!;
  const user = useSession((s) => s.user)!;
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [polling, setPolling] = React.useState(false);

  const { data: quote } = useQuery({
    queryKey: ["quote", groupId, cycleId],
    queryFn: () => getPaymentQuote(token, groupId, cycleId),
  });

  async function pollStatus(reference: string, amount: string): Promise<void> {
    setPolling(true);
    for (let i = 0; i < 20; i += 1) {
      await new Promise((r) => setTimeout(r, 3000));
      const status = await getPaymentStatus(token, reference);
      if (status.status === "success") {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        navigation.replace("PaymentSuccess", { reference, amount });
        return;
      }
      if (status.status === "failed") {
        setError("Payment failed. Please try again.");
        setPolling(false);
        return;
      }
    }
    setPolling(false);
    setError("Payment still pending. We'll update your ledger when Paystack confirms.");
  }

  return (
    <Screen scroll>
      <View style={styles.hero}>
        <Text style={styles.title}>Confirm payment</Text>
        <Text style={styles.subtitle}>Approve the MoMo prompt on your phone.</Text>
      </View>
      <Card>
        <View style={styles.row}>
          <Text style={styles.label}>Contribution</Text>
          <MoneyText amount={quote?.contribution ?? "--"} />
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Service fee</Text>
          <MoneyText amount={quote?.serviceFee ?? "--"} />
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.totalLabel}>Total</Text>
          <MoneyText amount={quote?.total ?? "--"} large />
        </View>
      </Card>
      <Card>
        <Text style={styles.label}>Payment method</Text>
        <Text style={styles.method}>
          {user.momoNetwork?.toUpperCase() ?? "MTN"} MoMo ({user.momoNumber ?? user.phoneNumber})
        </Text>
      </Card>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        label={polling ? "Waiting for approval..." : `Pay GHS ${quote?.total ?? ""}`}
        loading={loading || polling}
        onPress={async () => {
          setLoading(true);
          setError(null);
          try {
            const idempotencyKey = `mob_${Date.now()}_${groupId}`;
            const result = await initiatePayment(
              token,
              pinStepUp,
              groupId,
              cycleId,
              idempotencyKey,
            );
            if (result.authorizationUrl) {
              await WebBrowser.openBrowserAsync(result.authorizationUrl);
            }
            if (result.gatewayReference) {
              void pollStatus(result.gatewayReference, quote?.total ?? "");
            }
          } catch (err) {
            setError(err instanceof Error ? err.message : "Payment failed");
          } finally {
            setLoading(false);
          }
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.indigo900, borderRadius: 16, padding: 16 },
  title: { ...typography.title, color: colors.white },
  subtitle: { color: colors.slate200, marginTop: 4 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  label: { color: colors.slate500 },
  totalLabel: { fontWeight: "800", color: colors.slate900 },
  divider: { height: 1, backgroundColor: colors.slate200 },
  method: { color: colors.slate700, marginTop: 4 },
  error: { color: colors.danger, textAlign: "center" },
});
