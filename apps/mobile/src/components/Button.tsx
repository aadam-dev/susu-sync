import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";
import { colors, radii, spacing, typography } from "../theme/tokens";

type Variant = "primary" | "secondary" | "ghost" | "danger";

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
};

export function Button({
  label,
  onPress,
  variant = "primary",
  disabled,
  loading,
}: Props): React.JSX.Element {
  return (
    <Pressable
      style={[
        styles.base,
        styles[variant],
        (disabled || loading) && styles.disabled,
      ]}
      onPress={onPress}
      disabled={disabled || loading}
    >
      {loading ? (
        <ActivityIndicator color={variant === "ghost" ? colors.blue600 : colors.white} />
      ) : (
        <Text style={[styles.label, variant === "ghost" && styles.ghostLabel]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radii.md,
    paddingVertical: spacing.md + 2,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
  },
  primary: { backgroundColor: colors.blue600 },
  secondary: { backgroundColor: colors.indigo800 },
  ghost: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: colors.slate200,
  },
  danger: { backgroundColor: colors.danger },
  disabled: { opacity: 0.5 },
  label: { ...typography.subtitle, color: colors.white },
  ghostLabel: { color: colors.slate900 },
});
