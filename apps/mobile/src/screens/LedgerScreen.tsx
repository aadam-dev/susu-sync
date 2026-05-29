import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import React from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "../components/Button";
import { MoneyText } from "../components/MoneyText";
import { getCurrentCycle, getLedger, getPaymentQuote } from "../lib/api";
import { AppStackParams } from "../navigation/types";
import { useSession } from "../store/session";
import { colors, spacing, typography } from "../theme/tokens";

type Props = NativeStackScreenProps<AppStackParams, "Ledger">;

const colorMap = {
  gray: "#9e9e9e",
  yellow: "#fbc02d",
  red: "#e53935",
  green: "#2e7d32",
};

export function LedgerScreen({ navigation, route }: Props): React.JSX.Element {
  const { groupId, groupName } = route.params;
  const token = useSession((s) => s.token)!;
  const pinStepUp = useSession((s) => s.pinStepUpToken);
  const setLocked = useSession((s) => s.setLocked);

  const { data, isLoading, error } = useQuery({
    queryKey: ["ledger", groupId, token],
    queryFn: async () => {
      const [cycle, ledger, quote] = await Promise.all([
        getCurrentCycle(token, groupId),
        getLedger(token, groupId),
        getCurrentCycle(token, groupId).then(async (c) =>
          c ? getPaymentQuote(token, groupId, c.id) : null,
        ),
      ]);
      return { cycle, members: ledger.members, quote };
    },
  });

  const paidCount = data?.members.filter((m) => m.statusColor === "green").length ?? 0;
  const total = data?.members.length ?? 0;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <Text style={styles.title}>{groupName ?? "Visual Ledger"}</Text>
        <Text style={styles.subtitle}>
          Beneficiary: {data?.cycle?.beneficiary.fullName ?? "—"}
        </Text>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: total ? `${(paidCount / total) * 100}%` : "0%" },
            ]}
          />
        </View>
        <Text style={styles.progressLabel}>
          {paidCount}/{total} members paid
        </Text>
      </View>
      {isLoading ? <ActivityIndicator color={colors.blue600} /> : null}
      {error ? <Text style={styles.error}>{(error as Error).message}</Text> : null}
      <View style={styles.legendRow}>
        {(["green", "yellow", "red", "gray"] as const).map((status) => (
          <View key={status} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colorMap[status] }]} />
            <Text style={styles.legendLabel}>{status}</Text>
          </View>
        ))}
      </View>
      <View style={styles.grid}>
        {data?.members.map((member) => (
          <View
            key={member.userId}
            style={[
              styles.avatar,
              { borderColor: colorMap[member.statusColor] },
              member.isBeneficiary && styles.beneficiaryCard,
            ]}
          >
            <Text style={styles.memberName}>{member.fullName}</Text>
            {member.isBeneficiary ? (
              <Text style={styles.beneficiary}>Current beneficiary</Text>
            ) : null}
          </View>
        ))}
      </View>
      {data?.quote ? <MoneyText amount={data.quote.total} large /> : null}
      <Button
        label={`Pay ${data?.quote?.total ? `GHS ${data.quote.total}` : ""}`}
        disabled={!data?.cycle}
        onPress={() => {
          if (!pinStepUp) {
            setLocked(true);
            navigation.navigate("PinLock");
            return;
          }
          if (data?.cycle) {
            navigation.navigate("Payment", { groupId, cycleId: data.cycle.id });
          }
        }}
      />
      <Button
        label="Invite members"
        variant="secondary"
        onPress={() =>
          navigation.navigate("Invite", {
            groupId,
            groupName: groupName ?? "Group",
          })
        }
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.slate50 },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 40 },
  hero: { backgroundColor: colors.indigo900, borderRadius: 16, padding: spacing.lg, gap: 8 },
  title: { ...typography.title, color: colors.white },
  subtitle: { color: colors.slate200 },
  progressTrack: {
    height: 8,
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: 999,
    overflow: "hidden",
  },
  progressFill: { height: 8, backgroundColor: colors.gold400 },
  progressLabel: { color: colors.gold400, ...typography.caption },
  legendRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.slate200,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 6,
  },
  legendLabel: { textTransform: "capitalize", fontSize: 12, fontWeight: "600" },
  dot: { width: 8, height: 8, borderRadius: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  avatar: {
    width: "48%",
    minHeight: 94,
    borderWidth: 2.5,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.white,
    padding: 8,
  },
  beneficiaryCard: { backgroundColor: "#fffbeb" },
  memberName: { fontWeight: "700", textAlign: "center", color: colors.slate900 },
  beneficiary: { fontSize: 11, color: colors.gold500, marginTop: 6, fontWeight: "700" },
  error: { color: colors.danger },
});
