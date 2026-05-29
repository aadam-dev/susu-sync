import { useQuery } from "@tanstack/react-query";
import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { Screen } from "../components/Screen";
import { getBadges, getScore } from "../lib/api";
import { useSession } from "../store/session";
import { colors, typography } from "../theme/tokens";

import { CompositeNavigationProp, useNavigation } from "@react-navigation/native";
import { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { AppStackParams, AppTabParams } from "../navigation/types";

type ProfileNav = CompositeNavigationProp<
  BottomTabNavigationProp<AppTabParams, "Profile">,
  NativeStackNavigationProp<AppStackParams>
>;

export function ProfileScreen(): React.JSX.Element {
  const navigation = useNavigation<ProfileNav>();
  const token = useSession((s) => s.token)!;
  const user = useSession((s) => s.user)!;

  const { data: score, isLoading } = useQuery({
    queryKey: ["score", user.id],
    queryFn: () => getScore(token, user.id),
  });
  const { data: badges = [] } = useQuery({
    queryKey: ["badges", user.id],
    queryFn: () => getBadges(token, user.id),
  });

  return (
    <Screen scroll>
      <View style={styles.hero}>
        <Text style={styles.heroTitle}>Profile & Rewards</Text>
        <Text style={styles.heroSubtitle}>Build trust with every on-time payment.</Text>
      </View>
      <Card>
        <View style={styles.scoreRow}>
          <View style={styles.scoreRing}>
            {isLoading ? (
              <ActivityIndicator color={colors.success} />
            ) : (
              <Text style={styles.scoreValue}>{score ?? "--"}</Text>
            )}
          </View>
          <View>
            <Text style={styles.scoreLabel}>Reliability score</Text>
            <Text style={styles.scoreHint}>Higher score unlocks stronger group trust.</Text>
          </View>
        </View>
      </Card>
      <Text style={styles.label}>Trophy case</Text>
      <View style={styles.badges}>
        {badges.map((badge) => (
          <View key={badge.badgeType} style={styles.badge}>
            <Text style={styles.badgeText}>{badge.badgeType.replaceAll("_", " ")}</Text>
          </View>
        ))}
        {badges.length === 0 ? (
          <Text style={styles.empty}>Complete payments to earn badges.</Text>
        ) : null}
      </View>
      <Button label="KYC verification" variant="ghost" onPress={() => navigation.navigate("KycUpload")} />
      <Button label="Settings" variant="secondary" onPress={() => navigation.navigate("Settings")} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.indigo900, borderRadius: 16, padding: 16 },
  heroTitle: { color: colors.white, ...typography.title },
  heroSubtitle: { color: colors.slate200, marginTop: 4 },
  scoreRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  scoreRing: {
    width: 72,
    height: 72,
    borderRadius: 50,
    borderWidth: 6,
    borderColor: colors.success,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f0fdf4",
  },
  scoreValue: { fontWeight: "800", fontSize: 20, color: "#166534" },
  scoreLabel: { fontWeight: "800", color: colors.slate900 },
  scoreHint: { color: colors.slate500, marginTop: 2 },
  label: { fontWeight: "800", color: colors.slate900 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#fef3c7",
  },
  badgeText: { fontWeight: "700", color: "#92400e", textTransform: "capitalize" },
  empty: { color: colors.slate500 },
});
