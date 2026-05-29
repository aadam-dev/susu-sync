import { NativeStackScreenProps } from "@react-navigation/native-stack";
import React from "react";
import { StyleSheet, Text } from "react-native";
import { Button } from "../components/Button";
import { MoneyText } from "../components/MoneyText";
import { Screen } from "../components/Screen";
import { AppStackParams } from "../navigation/types";
import { colors, typography } from "../theme/tokens";

type Props = NativeStackScreenProps<AppStackParams, "PaymentSuccess">;

export function PaymentSuccessScreen({ navigation, route }: Props): React.JSX.Element {
  const { reference, amount } = route.params;

  return (
    <Screen scroll>
      <Text style={styles.emoji}>🎉</Text>
      <Text style={styles.title}>Payment successful</Text>
      <MoneyText amount={amount} large />
      <Text style={styles.ref}>Reference: {reference}</Text>
      <Button label="Back to groups" onPress={() => navigation.popToTop()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  emoji: { fontSize: 48, textAlign: "center" },
  title: { ...typography.title, color: colors.slate900, textAlign: "center" },
  ref: { color: colors.slate500, textAlign: "center" },
});
