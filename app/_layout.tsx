import "react-native-reanimated";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { usePathname } from "expo-router";
import {
  permission,
  activate,
  syncDelivery,
  invalidateRegistration,
} from "@/services/notifications/device";
import { supabase } from "@/services/auth/client";
import { defaults } from "../supabase/functions/_shared/plan";
import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ThemeProvider, useTheme } from "@/theme";
import { SessionProvider, useSession } from "@/features/auth/Session";
import { AppText } from "@/components";
import { SafeAreaView } from "react-native-safe-area-context";
function Gate() {
  const { state, preview } = useSession();
  const { colors } = useTheme();
  const path = usePathname();
  const callback = path.startsWith("/auth/") || path === "/notification";
  const uid = state.account?.id;
  useEffect(() => {
    if (Platform.OS === "web" || preview || callback) return;
    let live = true,
      frame = 0;
    if (uid) activate(uid);
    function ready() {
      cancelAnimationFrame(frame);
      if (AppState.currentState !== "active") return;
      frame = requestAnimationFrame(() => {
        if (!live || AppState.currentState !== "active") return;
        void permission(defaults, true)
          .then(async (status) => {
            if (!live || !uid) return;
            const { data, error } = await supabase()
              .from("notification_preferences")
              .select()
              .eq("user_id", uid)
              .maybeSingle();
            if (!live || error) return;
            const prefs = { ...defaults, ...data };
            if (status === "granted" || status === "limited")
              await permission(prefs);
            if (live) await syncDelivery(uid, prefs, status);
          })
          .catch(() => {
            /* The notification host retries after network recovery. */
          });
      });
    }
    ready();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        invalidateRegistration();
        ready();
      }
    });
    return () => {
      live = false;
      cancelAnimationFrame(frame);
      sub.remove();
    };
  }, [uid, preview, callback]);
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
        <Stack.Screen name="invite" />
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
