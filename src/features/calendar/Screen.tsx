import { useTogether } from "../together/Store";
import { togetherEvents } from "@/services/together/model";
import { useTabInset } from "@/navigation/TabLayout";
import { Companion } from "../friends/Sprite";
import { friendHour, resolvePose } from "@/services/friends/state";
import { usePreferredZone } from "../notifications/Host";
import { AppFab, fabClearance } from "@/components/AppFab";
import { sourceFilter } from "@/services/google/model";
import { useGoogle } from "../google/Store";
import { SyncStatus } from "../google/Panel";
import { useSettings } from "../account/Settings";
import { formatClock } from "@/services/account/settings";
import { useTaskRange } from "../task/Store";
import { TaskLine, TaskFailure } from "../task/Rows";
import { useDays } from "../dday/Store";
import { calendarDays } from "@/services/dday/calculate";
import { useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams } from "expo-router";
import Feather from "@expo/vector-icons/Feather";
import {
  AppText,
  AppButton,
  AppChip,
  AppIconButton,
  AppTextInput,
  Row,
  EmptyState,
  AppSkeleton,
  SectionHeader,
} from "@/components";
import { useTheme } from "@/theme";
import {
  dateLabel,
  shiftDay,
  validDay,
  weekOf,
  localClock,
} from "@/utils/dates";
import {
  modes,
  monthDays,
  advance,
  fields,
  type Mode,
} from "@/services/calendar/dates";
import type { Occurrence } from "@/services/calendar/types";
import { getEventsForDate } from "@/services/dashboard";
import { useCalendar } from "./Store";
import { Month, Swipe } from "./Month";

function EventLine({ event }: { event: Occurrence }) {
  const { colors } = useTheme();
  const { zone, open } = useCalendar();
  const { start, end, from, to } = fields(event, zone);
  const {
    value: { hour12 },
  } = useSettings();
  const timing = event.allDay
    ? "종일"
    : formatClock(from, hour12) + " – " + formatClock(to, hour12);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => open({ date: start, event })}
      style={{
        minHeight: 64,
        paddingVertical: 12,
        flexDirection: "row",
        gap: 12,
        borderBottomWidth: 1,
        borderColor: colors.border,
      }}
    >
      <View
        style={{
          width: 4,
          backgroundColor:
            event.google?.color ?? colors[event.color ?? "primary"],
          borderRadius: 4,
        }}
      />
      <View style={{ flex: 1, gap: 4 }}>
        <AppText variant="large">
          {event.shared ? "우리 · " : ""}
          {event.title}
        </AppText>
        <AppText>
          {start === end
            ? start + " · " + timing
            : start + " ~ " + end + " · " + timing}
        </AppText>
        <AppText variant="caption" style={{ color: colors.muted }}>
          {[
            event.location,
            !event.google && event.categoryName,
            event.sourceName,
            (event.google?.series || event.master.rule) && "반복",
            event.google?.readOnly && "읽기 전용",
          ]
            .filter(Boolean)
            .join(" · ")}
        </AppText>
      </View>
      <Feather
        name="chevron-right"
        color={colors.muted}
        size={18}
        style={{ alignSelf: "center" }}
      />
    </Pressable>
  );
}
export default function Calendar() {
  const inset = useTabInset();
  const { value: settings } = useSettings();
  const google = useGoogle();
  const { pair } = useTogether();
  const [source, selectSource] = useState("전체");
  const filter = source === "커플" && !pair ? "전체" : source;
  const includeDays = settings.days && ["전체", "D-Day"].includes(filter),
    includeTasks = settings.tasks && ["전체", "Task"].includes(filter);
  const { colors } = useTheme();
  const { zone, userId, open, range, categories, failure, retry, invalidate } =
    useCalendar();
  const { date, widgetTap } = useLocalSearchParams();
  const [now, tick] = useState(() => new Date());
  const today = localClock(now, zone).date;
  const hour = friendHour(now, usePreferredZone(), localClock(now, zone).hour);
  const [selected, pick] = useState(validDay(date) ? date : today);
  const filterKey = "days.sources." + userId;
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(filterKey)
      .then((v) => {
        if (active && v) selectSource(v);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [filterKey]);
  const [mode, setMode] = useState<Mode>("month");
  const [jump, showJump] = useState(false);
  const [month, inputMonth] = useState("");
  const [items, setItems] = useState<Occurrence[]>([]);
  const [error, fail] = useState(false);
  const [loading, wait] = useState(true);
  const pref = "days.calendar.mode." + userId;
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(pref)
      .then((v) => {
        if (active && v && Object.hasOwn(modes, v)) setMode(v as Mode);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pref]);
  useEffect(() => {
    const timer = setInterval(() => tick(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (validDay(date)) {
      if (widgetTap) selectSource("전체");
      pick(date);
    }
  }, [date, widgetTap]);
  const days = useMemo(
    () =>
      mode === "week"
        ? weekOf(selected, 0)
        : mode === "day"
          ? [selected]
          : monthDays(selected),
    [mode, selected],
  );
  const from = mode === "agenda" ? selected.slice(0, 8) + "01" : days[0],
    to =
      mode === "agenda"
        ? advance(from, "month", 1)
        : shiftDay(days[days.length - 1], 1);
  useEffect(() => {
    if (!categories.length) return;
    let active = true;
    wait(true);
    fail(false);

    range(from, to)
      .then((rows) => {
        if (active) setItems(rows);
      })
      .catch(() => {
        if (active) fail(true);
      })
      .finally(() => {
        if (active) wait(false);
      });
    return () => {
      active = false;
    };
  }, [range, from, to, categories]);
  const filtered = useMemo(
    () => [
      ...sourceFilter(items, filter),
      ...(pair && ["전체", "커플"].includes(filter)
        ? togetherEvents(pair, from, to, zone, true)
        : []),
    ],
    [items, filter, pair, from, to, zone],
  );
  const byDay = useMemo(
    () =>
      Object.fromEntries(
        days.map((d) => [d, getEventsForDate(filtered, d, zone)]),
      ),
    [days, filtered, zone],
  );
  const move = (step: number) => pick((value) => advance(value, mode, step));
  const dd = useDays();
  const special = useMemo(
    () => calendarDays(includeDays ? (dd.items ?? []) : [], from, to),
    [dd.items, from, to, includeDays],
  );
  const tasks = useTaskRange(from, to, "calendar");
  const visibleTasks = useMemo(
    () =>
      includeTasks
        ? tasks.rows?.filter((r) => settings.completed || !r.completed_at)
        : [],
    [tasks.rows, includeTasks, settings.completed],
  );
  const taskDays = useMemo(
    () => new Set(visibleTasks?.map((r) => r.due_date!)),
    [visibleTasks],
  );
  const grid = { selected, days, pick, byDay, today, special, taskDays };
  const header = (
    <View style={{ gap: 12 }}>
      <Row>
        <AppText variant="h1" accessibilityRole="header" style={{ flex: 1 }}>
          Calendar
        </AppText>
        <AppIconButton
          icon="chevron-left"
          label="이전 기간"
          onPress={() => move(-1)}
        />
        <AppIconButton
          icon="chevron-right"
          label="다음 기간"
          onPress={() => move(1)}
        />
      </Row>
      <Row>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="연월 선택"
          onPress={() => {
            inputMonth(selected.slice(0, 7));
            showJump(!jump);
          }}
          style={{ flex: 1, minHeight: 48, justifyContent: "center" }}
        >
          <Row>
            <AppText variant="h2" style={{ flexShrink: 1 }}>
              {selected.slice(0, 4)}년 {Number(selected.slice(5, 7))}월
            </AppText>
            <Feather name="chevron-down" size={18} color={colors.primary} />
          </Row>
        </Pressable>
        <AppButton label="오늘" onPress={() => pick(today)} />
      </Row>
      {jump && (
        <Row>
          <AppTextInput
            accessibilityLabel="연월"
            placeholder="YYYY-MM"
            value={month}
            onChangeText={inputMonth}
            style={{ flex: 1 }}
          />
          <AppButton
            label="이동"
            onPress={
              validDay(month + "-01")
                ? () => {
                    pick(month + "-01");
                    showJump(false);
                  }
                : undefined
            }
          />
        </Row>
      )}
      <Row style={{ gap: 4, flexWrap: "wrap" }}>
        {(Object.keys(modes) as Mode[]).map((m) => (
          <AppChip
            key={m}
            label={modes[m]}
            selected={m === mode}
            onPress={() => {
              setMode(m);
              void AsyncStorage.setItem(pref, m).catch(() => {});
            }}
          />
        ))}
      </Row>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 4, flexGrow: 1 }}
      >
        {[
          "전체",
          "DAYS",
          ...(pair ? ["커플"] : []),
          "Google Calendar",
          "D-Day",
          "Task",
        ].map((x) => (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ selected: filter === x }}
            accessibilityLabel={x === "DAYS" ? "개인" : x}
            key={x}
            onPress={() => {
              selectSource(x);
              void AsyncStorage.setItem(filterKey, x).catch(() => {});
            }}
            style={{
              minHeight: 48,
              minWidth: 48,
              flexGrow: 1,
              justifyContent: "center",
            }}
          >
            <View
              style={{
                borderRadius: 12,
                backgroundColor: x === filter ? colors.primary : colors.surface,
                paddingVertical: 8,
                paddingHorizontal: 6,
                alignItems: "center",
              }}
            >
              <AppText
                variant="caption"
                style={{
                  color: x === filter ? colors.background : colors.muted,
                }}
              >
                {x === "DAYS" ? "개인" : x}
              </AppText>
            </View>
          </Pressable>
        ))}
      </ScrollView>
      <SyncStatus showDisconnected={filter === "Google Calendar"} />
      {mode !== "agenda" && (
        <Swipe move={move}>
          <Month {...grid} />
        </Swipe>
      )}
      <Row>
        <View style={{ flex: 1 }}>
          <SectionHeader>
            {mode === "agenda"
              ? selected.slice(0, 7) + " 일정"
              : dateLabel(selected) + " 일정"}
          </SectionHeader>
        </View>
        {!loading &&
          !error &&
          !failure &&
          (selected === today || !byDay[selected]?.length) && (
            <Companion
              route="/calendar"
              pose={
                selected === today
                  ? (resolvePose({
                      hour,
                      now: now.getTime(),
                      events: byDay[selected] ?? [],
                      remaining: visibleTasks?.filter(
                        (t) => t.due_date === today && !t.completed_at,
                      ).length,
                      dday: !!special[selected],
                    }) ?? "IDLE")
                  : "EMPTY"
              }
            />
          )}
      </Row>
      {includeDays && dd.failed && (
        <AppButton label="디데이 불러오기 실패 · 다시 시도" onPress={dd.load} />
      )}
      {special[selected]?.map(({ item, mark }) => (
        <Pressable
          key={item.id}
          accessibilityRole="button"
          onPress={() => dd.open(item)}
          style={{
            backgroundColor: colors.secondary,
            borderRadius: 12,
            padding: 14,
            minHeight: 56,
          }}
        >
          <Row>
            <Feather name="heart" size={20} color={colors.primary} />
            <View style={{ flex: 1, gap: 4 }}>
              <AppText variant="large">{item.title}</AppText>
              <AppText variant="caption" style={{ color: colors.primary }}>
                D-Day · {mark.label}
              </AppText>
            </View>
            <Feather name="chevron-right" color={colors.muted} size={18} />
          </Row>
        </Pressable>
      ))}
      {includeTasks && tasks.failed && <TaskFailure retry={tasks.retry} />}
      {taskDays.has(selected) && (
        <>
          <Row>
            <Feather name="check-square" color={colors.success} size={17} />
            <AppText variant="large">할 일</AppText>
          </Row>
          {visibleTasks
            ?.filter((r) => r.due_date === selected)
            .map((r) => (
              <TaskLine key={r.key} item={r} compact />
            ))}
        </>
      )}
      {failure || error ? (
        <AppButton
          label="불러오기 실패 · 다시 시도"
          onPress={failure ? retry : invalidate}
        />
      ) : loading ? (
        <AppSkeleton />
      ) : null}
    </View>
  );
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <View
        style={{ flex: 1, width: "100%", alignSelf: "center", maxWidth: 900 }}
      >
        <FlatList
          style={{ flex: 1 }}
          contentContainerStyle={{
            padding: 16,
            paddingBottom: inset + fabClearance,
          }}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          data={
            mode === "agenda"
              ? [...filtered].sort((a, b) =>
                  a.startsAt.localeCompare(b.startsAt),
                )
              : byDay[selected]
          }
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <EventLine event={item} />}
          ListEmptyComponent={
            !loading &&
            !error &&
            !failure &&
            (!includeDays || dd.items) &&
            !special[selected] &&
            !taskDays.has(selected) &&
            visibleTasks &&
            (filter !== "Google Calendar" ||
              (google.state.connection && !google.error && !google.busy)) ? (
              <EmptyState
                icon="calendar"
                message={
                  filter === "Google Calendar"
                    ? "선택한 날짜에 Google Calendar 일정이 없습니다."
                    : "등록된 일정이 없어요."
                }
              />
            ) : undefined
          }
        />
        <AppFab
          label="일정 추가"
          right={20}
          onPress={() => open({ date: selected })}
        />
      </View>
    </SafeAreaView>
  );
}
