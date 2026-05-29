import { StatusBar } from "expo-status-bar";
import React from "react";
import { RootNavigator } from "./src/navigation/RootNavigator";

export default function App(): React.JSX.Element {
  return (
    <>
      <StatusBar style="auto" />
      <RootNavigator />
    </>
  );
}
