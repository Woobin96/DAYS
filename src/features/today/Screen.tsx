import { useSettings } from "../account/Settings";
import { formatClock } from "@/services/account/settings";
import { useRoutine } from "../routine/Store";
import { Columns } from "@/components/Layout";
import { Row } from "@/components";
import { RoutineCard } from "../routine/Card";
import { useCalendar } from "../calendar/Store";
import { Modes, OurDays } from "../together/Home";
import { useTogether } from "../together/Store";
import { Pressable as AttendanceLink } from "react-native";
import { useFriends } from "../friends/Store";
import { usePreferredZone } from "../notifications/Host";
import { Companion } from "../friends/Sprite";
import { useCompletion } from "../friends/TaskFriend";
import { friendHour, resolvePose } from "@/services/friends/state";
import { progress } from "@/services/task/logic";
import { useState, useEffect, useRef } from "react";
import { SyncStatus } from "../google/Panel";
import { TodayTasks } from "../task/Rows";
import { useTasks, useTodayTasks } from "../task/Store";
import { useDays } from "../dday/Store";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { AppScreen, AppText } from "@/components";
import { dateLabel, greeting, shiftDay, localClock } from "@/utils/dates";
import { useTheme } from "@/theme";
import { useSession } from "../auth/Session";
import { useTodayDashboard } from "./useTodayDashboard";
import { Week } from "./Week";
import { FeaturedCard } from "./FeaturedCard";
import { Header, QuickAdd } from "./Controls";
import { Heading, SectionData, Schedule } from "./Sections";

export default function Today() {
  const { state } = useSession();
  const { pair, our } = useTogether();
  if (our && pair) return <OurDays key={pair.id} />;
  return <Dashboard key={state.account?.id ?? "preview"} />;
}
function Dashboard() {
  const routine = useRoutine();
  const { colors } = useTheme();
  const router = useRouter();
  const tasks = useTasks();
  const calendarStore = useCalendar();
  const {
    value: { hour12 },
  } = useSettings();
  const { create, cards } = useDays();
  const { id, react, offline, collection } = useFriends();
  const [requested, request] = useState(false);
  const started = useRef(false);
  const {
    now,
    today,
    hour,
    zone,
    selected,
    week,
    pick,
    events,
    todayEvents,
    featured,
    upcoming,
    refresh,
    refreshing,
  } = useTodayDashboard();
  const stats = useTodayTasks(today);
  const { total, done } = progress(stats.rows ?? [], today);
  const reaction = useCompletion(stats.rows ?? [], today, !!stats.more);
  useEffect(() => {
    if (!requested) return;
    if (refreshing || stats.loading) {
      started.current = true;
      return;
    }
    if (!started.current) return;
    started.current = false;
    request(false);
    if (events.error || featured.error || upcoming.error || stats.failed)
      react("ERROR");
  }, [
    requested,
    refreshing,
    events.error,
    featured.error,
    upcoming.error,
    stats.loading,
    stats.failed,
    react,
  ]);
  const preferredHour = friendHour(now, usePreferredZone(), hour);
  const pose = resolvePose({
    now: now.getTime(),
    hour: preferredHour,
    events: todayEvents,
    remaining: stats.rows ? total - done : undefined,
    dday: cards.some((card) => card.today),
    reaction,
    offline,
    loading: requested,
    hidden: !id,
  });
  const prefix = today === selected ? "오늘의 " : dateLabel(selected) + " ";
  function calendar(date: string) {
    router.navigate({ pathname: "/calendar", params: { date } });
  }
  const next = todayEvents
    ?.filter((e) => !e.allDay && Date.parse(e.startsAt) > now.getTime())
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
  return (
    <AppScreen
      wide
      header={
        <Header
          action={
            <QuickAdd
              routes={{
                "event/new": () => calendarStore.open({ date: today, quick: true }),
                "dday/new": create,
                "task/new": () => tasks.create(selected),
              }}
            />
          }
        />
      }
      onRefresh={
        refresh
          ? () => {
              if (!refreshing) {
                request(true);
                refresh();
              }
            }
          : undefined
      }
      refreshing={refreshing}
    >
      <Modes />
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <AppText variant="caption" style={{ color: colors.muted }}>
              {today.slice(0, 4)}년 · {greeting(id ? preferredHour : hour)}
            </AppText>
            <AppText accessibilityRole="header" variant="display">
              {dateLabel(today)}
            </AppText>
            {todayEvents && stats.rows && (
              <AppText style={{ color: colors.muted }}>
                오늘 일정 {todayEvents.length}개 · 남은 할 일 {total - done}
                {stats.more ? "+" : ""}개
              </AppText>
            )}
          </View>
          {pose && <Companion route="/" size={64} pose={pose} touch />}
        </View>
        {!collection.preview && (
          <AttendanceLink
            accessibilityRole="button"
            style={{ minHeight: 48, justifyContent: "center" }}
            onPress={() =>
              router.navigate({ pathname: "/my", params: { friends: "1" } })
            }
          >
            <AppText style={{ color: colors.primary }}>
              {collection.fresh && collection.data
                ? "오늘 출석 완료 · 누적 " + collection.data.days + "일  ›"
                : "출석 확인 대기 중  ›"}
            </AppText>
          </AttendanceLink>
        )}
        <Week
          week={week}
          selected={selected}
          today={today}
          data={events.data}
          pick={pick}
          calendar={() => calendar(selected)}
        />
      </View>
      {next && selected === today && (
        <AttendanceLink
          accessibilityRole="button"
          accessibilityLabel={
            "다음 일정 " +
            formatClock(
              localClock(new Date(next.startsAt), zone).time,
              hour12,
            ) +
            " " +
            next.title
          }
          onPress={() => calendar(today)}
        >
          <Row
            style={{
              minHeight: 60,
              backgroundColor: colors.paper,
              borderRadius: 12,
              paddingHorizontal: 16,
              paddingVertical: 12,
            }}
          >
            <AppText variant="label" style={{ color: colors.primary }}>
              다음
            </AppText>
            <AppText variant="h3">
              {formatClock(
                localClock(new Date(next.startsAt), zone).time,
                hour12,
              )}
            </AppText>
            <AppText numberOfLines={2} variant="large" style={{ flex: 1 }}>
              {next.title}
            </AppText>
          </Row>
        </AttendanceLink>
      )}
      <Columns
        main={
          <>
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
          </>
        }
        aside={
          <>
            <View>
              <Heading
                title={prefix + "할 일"}
                open={() => {
                  routine.setActive(false);
                  router.navigate("/task");
                }}
                hint="Task 열기"
              />
              <TodayTasks key={selected} date={selected} />
            </View>
            <RoutineCard />
          </>
        }
      />
      <SectionData result={featured}>
        {(item) => <FeaturedCard item={item} />}
      </SectionData>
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
