import React from "react";
import { StyleSheet, Text } from "react-native";
import { colors, typography } from "../theme/tokens";

type Props = { amount: string; large?: boolean };

export function MoneyText({ amount, large }: Props): React.JSX.Element {
  return <Text style={[styles.base, large && styles.large]}>GHS {amount}</Text>;
}

const styles = StyleSheet.create({
  base: { ...typography.subtitle, color: colors.teal600 },
  large: { fontSize: 24, fontWeight: "800", color: colors.indigo900 },
});
