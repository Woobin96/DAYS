import "react-native-reanimated";
import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ThemeProvider, useTheme } from "@/theme";
import { SessionProvider, useSession } from "@/features/auth/Session";
import { AppText } from "@/components";
import { SafeAreaView } from "react-native-safe-area-context";
function Gate() {
  const { state, preview } = useSession();
  const { colors } = useTheme();
  const allowed = state.status === "AUTHENTICATED" || (__DEV__ && preview);
  return (
    <>
      {preview && (
        <SafeAreaView
          edges={["top"]}
          style={{ backgroundColor: colors.secondary }}
        >
          <AppText
            variant="caption"
            style={{ color: colors.primary, textAlign: "center", padding: 4 }}
          >
            Preview Mode · 개발용 미리보기
          </AppText>
        </SafeAreaView>
      )}
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "none",
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Protected guard={!allowed}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={allowed}>
          <Stack.Screen name="(tabs)" />
        </Stack.Protected>
        <Stack.Screen name="auth/callback" />
        <Stack.Screen name="auth/recovery" />
      </Stack>
    </>
  );
}
export default function Root() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <SessionProvider>
          <Gate />
        </SessionProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
