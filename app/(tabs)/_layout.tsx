import { DaysToastProvider, DaysToastHost } from "@/components/DaysToast";
import { DeveloperProvider } from "@/features/developer/Mode";
import { AdProvider } from "@/features/ads/Provider";
import { useSession } from "@/features/auth/Session";
import { RoutineProvider } from "@/features/routine/Store";
import { RewardHost } from "@/features/friends/Secrets";
import { FriendsProvider } from "@/features/friends/Store";
import { Onboarding } from "@/features/friends/Settings";
import { widgets } from "@/features/widgets/bridge";
import { WidgetHost } from "@/features/widgets/Host";
import { NoticeHost } from "@/features/notifications/Host";
import { SettingsProvider } from "@/features/account/Settings";
import { TaskProvider } from "@/features/task/Store";
import { DayProvider } from "@/features/dday/Store";
import { useReducedMotion } from "react-native-reanimated";
import { Tabs } from "expo-router";
import Feather from "@expo/vector-icons/Feather";
import { FloatingTabs } from "@/navigation/FloatingTabs";
import { TabLayout } from "@/navigation/TabLayout";
import { useTheme } from "@/theme";
import { CalendarProvider } from "@/features/calendar/Store";
const tabs = [
  ["index", "Home", "home"],
  ["calendar", "Calendar", "calendar"],
  ["dday", "D-Day", "flag"],
  ["task", "To-Do", "check-square"],
  ["my", "MY", "user"],
] as const;
export default function Navigation() {
  const { state } = useSession();
  return (
    <DaysToastProvider key={state.account?.id ?? "preview"}>
      <TabLayout>
        <CalendarProvider>
          <SettingsProvider>
            <FriendsProvider>
              <Onboarding>
                <AdProvider>
                  <TabBar />
                </AdProvider>
              </Onboarding>
            </FriendsProvider>
          </SettingsProvider>
        </CalendarProvider>
        <DaysToastHost />
      </TabLayout>
    </DaysToastProvider>
  );
}
function TabBar() {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  return (
    <DayProvider>
      <TaskProvider>
        <RoutineProvider>
          <NoticeHost>
            <DeveloperProvider>
              <RewardHost />
              {widgets && <WidgetHost />}
              <Tabs
                tabBar={(props) => <FloatingTabs {...props} />}
                screenOptions={{
                  headerShown: false,
                  animation: reduce ? "none" : "fade",
                  sceneStyle: { backgroundColor: colors.background },
                }}
              >
                {tabs.map(([name, title, icon]) => (
                  <Tabs.Screen
                    key={name}
                    name={name}
                    options={{
                      title,
                      tabBarIcon: ({ color, size }) => (
                        <Feather
                          name={icon}
                          size={size}
                          color={
                            typeof color === "string" ? color : colors.muted
                          }
                          allowFontScaling={false}
                        />
                      ),
                    }}
                  />
                ))}
              </Tabs>
            </DeveloperProvider>
          </NoticeHost>
        </RoutineProvider>
      </TaskProvider>
    </DayProvider>
  );
}
