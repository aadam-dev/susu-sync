import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, spacing, typography } from "../theme/tokens";

type Props = { title: string; subtitle: string };

export function EmptyState({ title, subtitle }: Props): React.JSX.Element {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    padding: spacing.lg,
    borderRadius: 16,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.slate200,
    gap: spacing.xs,
  },
  title: { ...typography.subtitle, color: colors.slate900 },
  subtitle: { ...typography.body, color: colors.slate500 },
});
