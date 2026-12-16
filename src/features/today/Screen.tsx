import { SyncStatus } from "../google/Panel";
import { TodayTasks } from "../task/Rows";
import { useTasks } from "../task/Store";
import { useDays } from "../dday/Store";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { AppScreen, AppText } from "@/components";
import { dateLabel, greeting, shiftDay } from "@/utils/dates";
import { useTheme } from "@/theme";
import { useSession } from "../auth/Session";
import { useTodayDashboard } from "./useTodayDashboard";
import { Week } from "./Week";
import { FeaturedCard } from "./FeaturedCard";
import { Header, QuickAdd } from "./Controls";
import { Heading, SectionData, Schedule } from "./Sections";

export default function Today() {
  const { state } = useSession();
  return <Dashboard key={state.account?.id ?? "preview"} />;
}
function Dashboard() {
  const { colors } = useTheme();
  const router = useRouter();
  const tasks = useTasks();
  const { create } = useDays();
  const {
    now,
    today,
    hour,
    zone,
    selected,
    week,
    pick,
    events,
    featured,
    upcoming,
    refresh,
    refreshing,
  } = useTodayDashboard();
  const prefix = today === selected ? "오늘의 " : dateLabel(selected) + " ";
  function calendar(date: string) {
    router.navigate({ pathname: "/calendar", params: { date } });
  }
  return (
    <AppScreen
      floating={
        <QuickAdd
          routes={{
            "dday/new": create,
            "task/new": () => tasks.create(selected),
          }}
        />
      }
      onRefresh={refresh}
      refreshing={refreshing}
    >
      <Header />
      <View style={{ gap: 8 }}>
        <AppText style={{ color: colors.muted }}>
          {dateLabel(today, true)}
        </AppText>
        <AppText variant="h1" style={{ letterSpacing: -1 }}>
          {greeting(hour)}
        </AppText>
        <Week
          week={week}
          selected={selected}
          today={today}
          data={events.data}
          pick={pick}
          calendar={() => calendar(selected)}
        />
      </View>
      <SectionData result={featured}>
        {(item) => <FeaturedCard item={item} />}
      </SectionData>
      <View>
        <Heading
          title={prefix + "일정"}
          open={() => calendar(selected)}
          hint="Calendar 열기"
        />
        <SyncStatus />
        <SectionData result={events}>
          {(value) => (
            <Schedule
              key={selected}
              events={value.byDate[selected] ?? []}
              date={selected}
              now={now}
              zone={zone}
              open={calendar}
            />
          )}
        </SectionData>
      </View>
      <View>
        <Heading
          title={prefix + "할 일"}
          open={() => router.navigate("/task")}
          hint="Task 열기"
        />
        <TodayTasks key={selected} date={selected} />
      </View>
      <View>
        <Heading
          title="다가오는 일정"
          open={() => calendar(shiftDay(today, 1))}
          hint="Calendar 열기"
        />
        <SectionData result={upcoming}>
          {(rows) => (
            <Schedule
              events={rows}
              date={today}
              now={now}
              zone={zone}
              open={calendar}
              upcoming
            />
          )}
        </SectionData>
      </View>
    </AppScreen>
  );
}
