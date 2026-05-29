import { CompositeNavigationProp, useNavigation } from "@react-navigation/native";
import { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import React from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { EmptyState } from "../components/EmptyState";
import { Screen } from "../components/Screen";
import { listGroups } from "../lib/api";
import { AppStackParams, AppTabParams } from "../navigation/types";
import { useSession } from "../store/session";
import { colors, spacing, typography } from "../theme/tokens";

type HomeNav = CompositeNavigationProp<
  BottomTabNavigationProp<AppTabParams, "Home">,
  NativeStackNavigationProp<AppStackParams>
>;

export function HomeScreen(): React.JSX.Element {
  const navigation = useNavigation<HomeNav>();
  const token = useSession((s) => s.token)!;
  const user = useSession((s) => s.user)!;
  const isLocked = useSession((s) => s.isLocked);

  React.useEffect(() => {
    if (isLocked) {
      navigation.navigate("PinLock");
    }
  }, [isLocked, navigation]);

  const { data: groups = [], isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ["groups", token],
    queryFn: () => listGroups(token),
    enabled: Boolean(token) && !isLocked,
  });

  return (
    <Screen style={styles.screen}>
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>SusuSync</Text>
        <Text style={styles.header}>Hi, {user.fullName.split(" ")[0]}</Text>
        <Text style={styles.score}>Track your groups and stay on schedule.</Text>
      </View>
      {isLoading ? <ActivityIndicator color={colors.blue600} /> : null}
      <FlatList
        data={groups}
        refreshing={isRefetching}
        onRefresh={() => void refetch()}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={<Text style={styles.sectionTitle}>Active Groups</Text>}
        ListEmptyComponent={
          !isLoading ? (
            <EmptyState
              title="No groups yet"
              subtitle="Create a group or join with an invite link."
            />
          ) : null
        }
        renderItem={({ item }) => (
          <Pressable
            style={styles.card}
            onPress={() =>
              navigation.navigate("Ledger", { groupId: item.id, groupName: item.name })
            }
          >
            <View style={styles.cardRow}>
              <Text style={styles.groupName}>{item.name}</Text>
              <View style={styles.chip}>
                <Text style={styles.chipText}>{item.cycles.length} cycles</Text>
              </View>
            </View>
            <Text style={styles.cardHint}>GHS {item.contributionAmount} per round</Text>
          </Pressable>
        )}
      />
      {error ? <Text style={styles.error}>{(error as Error).message}</Text> : null}
      <Pressable onPress={() => navigation.navigate("JoinGroup", {})}>
        <Text style={styles.joinLink}>Have an invite? Join a group</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingBottom: 0 },
  hero: {
    backgroundColor: colors.indigo900,
    borderRadius: 20,
    padding: spacing.lg,
    gap: 6,
    marginBottom: spacing.md,
  },
  eyebrow: { color: colors.gold400, ...typography.caption, letterSpacing: 0.7 },
  header: { color: colors.white, fontSize: 24, fontWeight: "800" },
  score: { color: colors.slate200, fontSize: 14 },
  sectionTitle: { ...typography.subtitle, color: colors.slate900, marginBottom: spacing.sm },
  list: { gap: spacing.sm, paddingBottom: 80 },
  card: {
    padding: spacing.md,
    borderRadius: 14,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.slate200,
    gap: 6,
  },
  cardRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  groupName: { fontWeight: "700", fontSize: 17, color: colors.slate900 },
  chip: {
    backgroundColor: "#dbeafe",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipText: { color: colors.blue600, fontWeight: "700", fontSize: 12 },
  cardHint: { color: colors.slate500 },
  error: { color: colors.danger },
  joinLink: { color: colors.blue600, fontWeight: "700", textAlign: "center", marginTop: 8 },
});
