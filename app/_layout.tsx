import "react-native-reanimated";
import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ThemeProvider, useTheme } from "@/theme";
import { useState } from "react";
import { Preview } from "@/features/auth/preview";
function Gate() {
  const [preview, enter] = useState(false);
  const { colors } = useTheme();
  return (
    <Preview.Provider
      value={() => {
        if (__DEV__) enter(true);
      }}
    >
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "none",
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Protected guard={!__DEV__ || !preview}>
          <Stack.Screen name="(auth)/login" />
        </Stack.Protected>
        <Stack.Protected guard={__DEV__ && preview}>
          <Stack.Screen name="(tabs)" />
        </Stack.Protected>
      </Stack>
    </Preview.Provider>
  );
}
export default function Root() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <Gate />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
