import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { NavigationContainer, LinkingOptions } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import React from "react";
import { ActivityIndicator, View } from "react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BiometricPromptScreen } from "../screens/auth/BiometricPromptScreen";
import { OtpScreen } from "../screens/auth/OtpScreen";
import { PhoneEntryScreen } from "../screens/auth/PhoneEntryScreen";
import { PinSetupScreen } from "../screens/auth/PinSetupScreen";
import { ProfileSetupScreen } from "../screens/auth/ProfileSetupScreen";
import { CreateGroupScreen } from "../screens/CreateGroupScreen";
import { HomeScreen } from "../screens/HomeScreen";
import { InviteScreen } from "../screens/InviteScreen";
import { JoinGroupScreen } from "../screens/JoinGroupScreen";
import { KycUploadScreen } from "../screens/KycUploadScreen";
import { LedgerScreen } from "../screens/LedgerScreen";
import { PaymentScreen } from "../screens/PaymentScreen";
import { PaymentSuccessScreen } from "../screens/PaymentSuccessScreen";
import { PinLockScreen } from "../screens/PinLockScreen";
import { ProfileScreen } from "../screens/ProfileScreen";
import { SettingsScreen } from "../screens/SettingsScreen";
import { useSession } from "../store/session";
import { AppStackParams, AppTabParams, AuthStackParams } from "./types";

const AuthStack = createNativeStackNavigator<AuthStackParams>();
const AppStack = createNativeStackNavigator<AppStackParams>();
const Tab = createBottomTabNavigator<AppTabParams>();

const queryClient = new QueryClient();

const linking: LinkingOptions<AppStackParams> = {
  prefixes: ["sususync://", "https://sususync.app"],
  config: {
    screens: {
      JoinGroup: "join/:token",
    },
  },
};

function AuthNavigator(): React.JSX.Element {
  return (
    <AuthStack.Navigator screenOptions={{ headerShown: false }}>
      <AuthStack.Screen name="PhoneEntry" component={PhoneEntryScreen} />
      <AuthStack.Screen name="Otp" component={OtpScreen} />
      <AuthStack.Screen name="ProfileSetup" component={ProfileSetupScreen} />
      <AuthStack.Screen name="PinSetup" component={PinSetupScreen} />
      <AuthStack.Screen name="BiometricPrompt" component={BiometricPromptScreen} />
    </AuthStack.Navigator>
  );
}

function MainTabs(): React.JSX.Element {
  return (
    <Tab.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: "#f8fafc" },
        headerTitleStyle: { fontWeight: "700" },
        tabBarActiveTintColor: "#2563eb",
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: "Groups" }} />
      <Tab.Screen name="CreateGroup" component={CreateGroupScreen} options={{ title: "Create" }} />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen as React.ComponentType}
        options={{ title: "Profile" }}
      />
    </Tab.Navigator>
  );
}

function AppNavigator(): React.JSX.Element {
  return (
    <AppStack.Navigator
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: "#f8fafc" },
        contentStyle: { backgroundColor: "#f8fafc" },
      }}
    >
      <AppStack.Screen name="Tabs" component={MainTabs} options={{ headerShown: false }} />
      <AppStack.Screen name="Ledger" component={LedgerScreen} options={{ title: "Visual Ledger" }} />
      <AppStack.Screen name="Payment" component={PaymentScreen} options={{ title: "Pay" }} />
      <AppStack.Screen
        name="PaymentSuccess"
        component={PaymentSuccessScreen}
        options={{ title: "Success", headerBackVisible: false }}
      />
      <AppStack.Screen name="Invite" component={InviteScreen} options={{ title: "Invite" }} />
      <AppStack.Screen name="JoinGroup" component={JoinGroupScreen} options={{ title: "Join Group" }} />
      <AppStack.Screen name="KycUpload" component={KycUploadScreen} options={{ title: "KYC" }} />
      <AppStack.Screen
        name="PinLock"
        component={PinLockScreen}
        options={{ title: "Unlock", presentation: "modal" }}
      />
      <AppStack.Screen name="Settings" component={SettingsScreen} options={{ title: "Settings" }} />
    </AppStack.Navigator>
  );
}

export function RootNavigator(): React.JSX.Element {
  const { token, onboardingComplete, hydrated, hydrate } = useSession();

  React.useEffect(() => {
    void hydrate();
  }, [hydrate]);

  if (!hydrated) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const showApp = Boolean(token && onboardingComplete);

  return (
    <QueryClientProvider client={queryClient}>
      <NavigationContainer linking={showApp ? linking : undefined}>
        {showApp ? <AppNavigator /> : <AuthNavigator />}
      </NavigationContainer>
    </QueryClientProvider>
  );
}
