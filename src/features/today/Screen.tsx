import { TodaySummary } from "./Summary";
import { useBanner } from "../ads/Banner";
import { nextSchedule, summaryValues } from "./presentation";
import { useRoutine } from "../routine/Store";
import { Columns, usePage } from "@/components/Layout";
import { RoutineCard, routineProgress } from "../routine/Card";
import { useCalendar } from "../calendar/Store";
import { Modes, OurDays } from "../together/Home";
import { useTogether } from "../together/Store";
import { Pressable, View } from "react-native";
import { useFriends } from "../friends/Store";
import { usePreferredZone } from "../notifications/Host";
import { Companion } from "../friends/Sprite";
import { useCompletion } from "../friends/TaskFriend";
import { friendHour, resolvePose } from "@/services/friends/state";
import { progress } from "@/services/task/logic";
import { useState, useEffect, useRef, useMemo } from "react";
import { SyncStatus } from "../google/Panel";
import { TodayTasks, SelectedTasks } from "../task/Rows";
import { useTasks, useTodayTasks } from "../task/Store";
import { useDays } from "../dday/Store";
import { useRouter } from "expo-router";
import { AppScreen, AppSkeleton, AppText, Row } from "@/components";
import { dateLabel, greeting, shiftDay } from "@/utils/dates";
import { useTheme } from "@/theme";
import { useSession } from "../auth/Session";
import { useTodayDashboard } from "./useTodayDashboard";
import { Week } from "./Week";
import { FeaturedCard } from "./FeaturedCard";
import { Header, QuickAdd } from "./Controls";
import { Heading, SectionData, Schedule, NextSchedule } from "./Sections";

export default function Today() {
  const { state } = useSession();
  const { pair, our } = useTogether();
  if (our && pair) return <OurDays key={pair.id} />;
  return <Dashboard key={state.account?.id ?? "preview"} />;
}
function Dashboard() {
  const banner = useBanner("home");
  const { wide } = usePage();
  const routine = useRoutine();
  const { colors } = useTheme();
  const router = useRouter();
  const tasks = useTasks();
  const calendarStore = useCalendar();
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
    todayError,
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
  const next = nextSchedule(todayEvents, now, today, selected);
  // The routine provider refreshes on its own clock. Never let a midnight tap mark yesterday.
  const changingDay = !routine.preview && routine.today !== today;
  const routines = useMemo(
    () => routineProgress(routine.list, routine.today),
    [routine.list, routine.today],
  );
  function openTasks() {
    routine.setActive(false);
    router.navigate("/task");
  }
  const hero = (
    <Row>
      <View style={{ flex: 1, gap: 4 }}>
        <AppText variant="caption" style={{ color: colors.muted }}>
          {today.slice(0, 4)}년 · {greeting(id ? preferredHour : hour)}
        </AppText>
        <AppText accessibilityRole="header" variant="h1">
          {dateLabel(today)}
        </AppText>
        {!collection.preview && (
          <Pressable
            accessibilityRole="button"
            accessibilityHint="MY에서 출석 보기"
            style={{
              minHeight: 48,
              marginVertical: -8,
              justifyContent: "center",
              alignSelf: "flex-start",
            }}
            onPress={() =>
              router.navigate({ pathname: "/my", params: { friends: "1" } })
            }
          >
            <AppText
              variant="label"
              style={{
                color: collection.failed ? colors.error : colors.primary,
              }}
            >
              {collection.fresh && collection.data
                ? "오늘 출석 완료 · 누적 " + collection.data.days + "일  ›"
                : collection.failed
                  ? "출석 확인 실패  ›"
                  : "출석 확인 대기 중  ›"}
            </AppText>
          </Pressable>
        )}
      </View>
      {pose && <Companion route="/" size={68} pose={pose} touch />}
    </Row>
  );
  const summary = (
    <TodaySummary
      values={summaryValues(
        { count: todayEvents?.length, failed: todayError },
        {
          remaining: stats.rows ? total - done : undefined,
          failed: stats.failed,
          more: !!stats.more,
        },
        {
          preview: routine.preview,
          ready: routine.ready && !changingDay,
          error: routine.error,
          total: routines.s.total,
          percent: routines.s.percent,
        },
      )}
      actions={[() => calendar(today), openTasks, () => routine.open()]}
    />
  );
  const calendarWeek = (
    <Week
      week={week}
      selected={selected}
      today={today}
      data={events.data}
      pick={pick}
      calendar={() => calendar(selected)}
    />
  );
  const nextCard = next && (
    <NextSchedule event={next} zone={zone} open={() => calendar(today)} />
  );
  return (
    <AppScreen
      wide
      header={
        <Header
          action={
            <QuickAdd
              routes={{
                "event/new": () =>
                  calendarStore.open({ date: today, quick: true }),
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
      <View style={{ gap: wide ? 16 : 4 }}>
        <View
          style={{
            gap: wide ? 32 : 6,
            flexDirection: wide ? "row" : "column",
            alignItems: wide ? "center" : "stretch",
          }}
        >
          <View style={{ flex: wide ? 1.15 : undefined }}>{hero}</View>
          <View style={{ flex: wide ? 1 : undefined }}>{summary}</View>
        </View>
        {wide && nextCard ? (
          <Columns main={calendarWeek} aside={nextCard} />
        ) : (
          calendarWeek
        )}
      </View>
      {!wide && nextCard}
      <Columns
        main={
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
        }
        aside={
          <>
            <View>
              <Heading
                title={prefix + "할 일"}
                open={openTasks}
                hint="Task 열기"
              />
              {selected === today ? (
                <TodayTasks key={today} date={today} result={stats} />
              ) : (
                <SelectedTasks key={selected} date={selected} />
              )}
            </View>
            {changingDay ? (
              <View accessible accessibilityLabel="오늘의 루틴 불러오는 중">
                <AppSkeleton />
              </View>
            ) : (
              <RoutineCard home={routines} />
            )}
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
      {banner}
    </AppScreen>
  );
}
