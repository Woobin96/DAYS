import { RewardHost } from "@/features/friends/Secrets";
import { FriendsProvider } from "@/features/friends/Store";
import { Onboarding } from "@/features/friends/Settings";
import { widgets } from "@/features/widgets/bridge";
import { WidgetHost } from "@/features/widgets/Host";
import { NoticeHost } from "@/features/notifications/Host";
import { SettingsProvider, useSettings } from "@/features/account/Settings";
import { TaskProvider } from "@/features/task/Store";
import { DayProvider } from "@/features/dday/Store";
import { Tabs } from "expo-router";
import Feather from "@expo/vector-icons/Feather";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useWindowDimensions } from "react-native";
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
            <TabBar />
          </Onboarding>
        </FriendsProvider>
      </SettingsProvider>
    </CalendarProvider>
  );
}
function TabBar() {
  const { pulse } = useSettings();
  const { colors, fonts } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { fontScale, width } = useWindowDimensions();
  return (
    <DayProvider>
      <TaskProvider>
        <NoticeHost>
          <RewardHost />
          {widgets && <WidgetHost />}
          <Tabs
            screenListeners={{ tabPress: () => pulse() }}
            screenOptions={{
              headerShown: false,
              animation: "none",
              tabBarLabelPosition: "below-icon",
              tabBarActiveTintColor: colors.primary,
              tabBarInactiveTintColor: colors.muted,
              sceneStyle: { backgroundColor: colors.background },
              tabBarStyle: {
                backgroundColor: colors.surface,
                borderTopColor: colors.border,
                height: 64 + bottom + Math.max(0, fontScale - 1) * 16,
                paddingTop: 6,
                paddingBottom: bottom + 6,
                paddingHorizontal: Math.max(0, (width - 620) / 2),
              },
              tabBarLabelStyle: {
                fontSize: width < 360 ? 10 : 12,
                fontFamily: fonts ? "Medium" : undefined,
              },
            }}
          >
            {tabs.map(([name, title, icon]) => (
              <Tabs.Screen
                key={name}
                name={name}
                options={{
                  title,
                  tabBarIcon: ({ focused }) => (
                    <Feather
                      name={icon}
                      size={22}
                      color={focused ? colors.primary : colors.muted}
                    />
                  ),
                }}
              />
            ))}
          </Tabs>
        </NoticeHost>
      </TaskProvider>
    </DayProvider>
  );
}
