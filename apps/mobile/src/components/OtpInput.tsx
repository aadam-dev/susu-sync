import React from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { colors, radii, spacing } from "../theme/tokens";

type Props = {
  value: string;
  onChange: (value: string) => void;
  length?: number;
};

export function OtpInput({ value, onChange, length = 6 }: Props): React.JSX.Element {
  const digits = value.padEnd(length, " ").split("").slice(0, length);

  return (
    <View style={styles.row}>
      {digits.map((digit, index) => (
        <TextInput
          key={index}
          style={styles.box}
          keyboardType="number-pad"
          maxLength={1}
          value={digit.trim()}
          onChangeText={(text) => {
            const next = value.split("");
            next[index] = text.replace(/\D/g, "").slice(-1);
            onChange(next.join("").replace(/\s/g, "").slice(0, length));
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: spacing.sm, justifyContent: "center" },
  box: {
    width: 44,
    height: 52,
    borderWidth: 1,
    borderColor: colors.slate200,
    borderRadius: radii.md,
    textAlign: "center",
    fontSize: 20,
    fontWeight: "700",
    backgroundColor: colors.white,
    color: colors.slate900,
  },
});
