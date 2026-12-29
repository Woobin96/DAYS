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
import { Tabs } from "expo-router";
import Feather from "@expo/vector-icons/Feather";
import { FloatingTabs } from "@/navigation/FloatingTabs";
import { TabLayout } from "@/navigation/TabLayout";
import { useTheme } from "@/theme";
import { CalendarProvider } from "@/features/calendar/Store";
const tabs = [
  ["index", "Today", "home"],
  ["calendar", "Calendar", "calendar"],
  ["dday", "D-Day", "heart"],
  ["task", "Task", "check-square"],
  ["my", "MY", "user"],
] as const;
export default function Navigation() {
  return (
    <CalendarProvider>
      <SettingsProvider>
        <FriendsProvider>
          <Onboarding>
            <TabLayout>
              <TabBar />
            </TabLayout>
          </Onboarding>
        </FriendsProvider>
      </SettingsProvider>
    </CalendarProvider>
  );
}
function TabBar() {
  const { colors } = useTheme();
  return (
    <DayProvider>
      <TaskProvider>
        <RoutineProvider>
          <NoticeHost>
            <RewardHost />
            {widgets && <WidgetHost />}
            <Tabs
              tabBar={(props) => <FloatingTabs {...props} />}
              screenOptions={{
                headerShown: false,
                animation: "none",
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
                        color={typeof color === "string" ? color : colors.muted}
                        allowFontScaling={false}
                      />
                    ),
                  }}
                />
              ))}
            </Tabs>
          </NoticeHost>
        </RoutineProvider>
      </TaskProvider>
    </DayProvider>
  );
}
