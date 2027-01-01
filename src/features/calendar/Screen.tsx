import { usePage } from "@/components/Layout";
import { Segments, AppTextInput } from "@/components";
import { Reveal } from "@/components/Motion";
import { useTogether } from "../together/Store";
import { togetherEvents } from "@/services/together/model";
import { useTabInset } from "@/navigation/TabLayout";
import { Companion } from "../friends/Sprite";
import { friendHour, resolvePose } from "@/services/friends/state";
import { usePreferredZone } from "../notifications/Host";
import { AddAction } from "@/components/AddAction";
import { sourceFilter } from "@/services/google/model";
import { useGoogle } from "../google/Store";
import { SyncStatus } from "../google/Panel";
import { useSettings } from "../account/Settings";
import { formatClock } from "@/services/account/settings";
import { useTaskRange } from "../task/Store";
import { TaskLine, TaskFailure } from "../task/Rows";
import { useDays } from "../dday/Store";
import { calendarDays } from "@/services/dday/calculate";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppState, FlatList, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNetworkState } from "expo-network";
import { useDisplay, density } from "@/storage/calendarDisplay";
import { selectMonth } from "@/utils/picker";
import { indexEvents, occurrenceKey } from "@/services/calendar/layout";
import { Timeline } from "./Timeline";
import { useLocalSearchParams } from "expo-router";
import Feather from "@expo/vector-icons/Feather";
import {
  AppText,
  AppButton,
  AppChip,
  AppIconButton,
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

import { useCalendar } from "./Store";
import { PickerDialog } from "@/components/PickerField";
import { Month, Swipe } from "./Month";

function EventLine({ event, zone }: { event: Occurrence; zone: string }) {
  const { colors } = useTheme();
  const { open } = useCalendar();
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
        <AppText style={{ color: colors.textSecondary }}>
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
  const { date, widgetTap } = useLocalSearchParams();
  const {
    userId,
    open,
    range,
    categories,
    failure,
    retry,
    invalidate,
    zone: fallback,
  } = useCalendar();
  const preferred = usePreferredZone();
  const zone = useMemo(() => {
    try {
      return new Intl.DateTimeFormat("en", {
        timeZone: preferred || fallback,
      }).resolvedOptions().timeZone;
    } catch {
      return fallback;
    }
  }, [preferred, fallback]);
  const {
    mode,
    chooseMode,
    source,
    selectSource,
    display,
    configure,
    warning,
  } = useDisplay(userId, !!widgetTap);
  const page = usePage();
  const [searching, search] = useState(false),
    [query, type] = useState("");
  const term = query.trim().toLocaleLowerCase();
  const modesList = Object.keys(modes) as Mode[];
  const [options, showOptions] = useState(false);
  const network = useNetworkState();
  const offline =
    network.isConnected === false || network.isInternetReachable === false;
  const filter = source === "커플" && !pair ? "전체" : source;
  const includeDays = settings.days && ["전체", "D-Day"].includes(filter),
    includeTasks = settings.tasks && ["전체", "Task"].includes(filter);
  const { colors } = useTheme();
  const [now, tick] = useState(() => new Date());
  const today = localClock(now, zone).date;
  const hour = friendHour(now, zone, localClock(now, zone).hour);
  const [selected, pick] = useState(validDay(date) ? date : today);
  const [previousToday, remember] = useState(today);
  useEffect(() => {
    if (previousToday !== today) {
      pick((day) => (day === previousToday ? today : day));
      remember(today);
    }
  }, [previousToday, today]);
  const top =
    useRef<FlatList<{ event: Occurrence; day: string; first: boolean }>>(null);
  const [jump, showJump] = useState(false);
  const [snapshot, setSnapshot] = useState<{
    key: string;
    rows: Occurrence[];
  }>();
  const [error, fail] = useState("");
  const [loading, wait] = useState(true);
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    function update(state: string) {
      clearInterval(timer);
      if (state === "active") {
        tick(new Date());
        timer = setInterval(() => tick(new Date()), 30000);
      }
    }
    update(AppState.currentState ?? "active");
    const listener = AppState.addEventListener("change", update);
    return () => {
      listener.remove();
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (validDay(date)) pick(date);
  }, [date, widgetTap]);
  const month = selected.slice(0, 7);
  const days = useMemo(() => {
    if (mode === "week") return weekOf(selected, display.start);
    if (mode === "day") return [selected];
    const grid = monthDays(selected, display.start);
    return mode === "agenda" ? grid.filter((d) => d.startsWith(month)) : grid;
  }, [mode, selected, month, display.start]);
  const visible = useMemo(
    () =>
      mode === "month" && !display.adjacent
        ? days.filter((d) => d.startsWith(month))
        : days,
    [mode, days, month, display.adjacent],
  );
  const from = visible[0],
    to = shiftDay(visible[visible.length - 1], 1);
  const key = JSON.stringify([
    userId,
    zone,
    from,
    to,
    google.state.connection?.id,
    google.state.calendars.filter((c) => c.selected).map((c) => c.calendar_id),
  ]);
  useEffect(() => {
    if (!categories.length) {
      setSnapshot(undefined);
      wait(!failure);
      return;
    }
    let active = true;
    wait(true);
    fail("");
    const timeout = setTimeout(() => {
      active = false;
      fail("응답 시간이 초과됐습니다.");
      wait(false);
    }, 20000);
    const debounce = setTimeout(() => {
      range(from, to, zone)
        .then((rows) => {
          if (active) setSnapshot({ key, rows });
        })
        .catch((e) => {
          if (!active) return;
          const code = String(e?.code ?? e?.status ?? e?.message);
          if (["PGRST301", "PGRST303", "401", "account"].includes(code)) {
            setSnapshot(undefined);
            fail("로그인이 만료되었습니다. 다시 로그인해 주세요.");
          } else if (["42501", "403"].includes(code)) {
            setSnapshot(undefined);
            fail("캘린더 접근 권한을 확인해 주세요.");
          } else
            fail(
              offline
                ? "네트워크 연결을 확인해 주세요."
                : "일정 조회에 실패했습니다.",
            );
        })
        .finally(() => {
          clearTimeout(timeout);
          if (active) wait(false);
        });
    }, 90);
    return () => {
      active = false;
      clearTimeout(debounce);
      clearTimeout(timeout);
    };
  }, [range, from, to, categories, zone, key, failure, offline]);
  const filtered = useMemo(() => {
    const denied = [
      "permission",
      "missing",
      "reauth",
      "session",
      "revoke",
    ].includes(google.error);
    const rows =
      snapshot?.key === key
        ? snapshot.rows.filter(
            (row) =>
              row &&
              (!row.google ||
                (!denied &&
                  google.state.connection &&
                  google.state.calendars.some(
                    (c) =>
                      c.selected &&
                      c.calendar_id === row.google?.calendar &&
                      !["permission", "missing", "reauth"].includes(
                        c.problem ?? "",
                      ),
                  ))) &&
              (row.google ||
                !row.categoryId ||
                categories.some((c) => c.id === row.categoryId)),
          )
        : [];
    return [
      ...sourceFilter(
        denied
          ? rows.map((r) => (r.linked ? { ...r, linked: false } : r))
          : rows,
        filter,
      ),
      ...(pair && ["전체", "커플"].includes(filter)
        ? togetherEvents(pair, from, to, zone, true)
        : []),
    ];
  }, [
    snapshot,
    key,
    categories,
    filter,
    pair,
    from,
    to,
    zone,
    google.error,
    google.state,
  ]);
  const { byDay, invalid } = useMemo(
    () => indexEvents(filtered, visible, zone),
    [filtered, visible, zone],
  );
  const list = useMemo(
    () =>
      (term ? visible : mode === "agenda" ? days : [selected]).flatMap((day) =>
        (byDay[day] ?? [])
          .filter(
            (e) =>
              !term ||
              [e.title, e.location, e.description].some((s) =>
                s?.toLocaleLowerCase().includes(term),
              ),
          )
          .map((event, i) => ({ event, day, first: i === 0 })),
      ),
    [days, selected, byDay, mode, term, visible],
  );
  const move = (step: number) =>
    pick((value) => {
      const next = advance(value, mode, step);
      return validDay(next) && next >= "0001-01-01" ? next : value;
    });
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
  const grid = {
    selected,
    days,
    pick,
    byDay,
    today,
    special,
    taskDays,
    display: mode === "month" ? display : { ...display, adjacent: true },
    reveal: (day: string) => {
      pick(day);
      chooseMode("day");
    },
  };
  const header = (
    <View style={{ gap: 4 }}>
      <Row style={{ gap: 0 }}>
        <Pressable
          accessibilityRole="button"
          onPress={() => pick(today)}
          style={{ minWidth: 48, minHeight: 48, justifyContent: "center" }}
        >
          <AppText variant="large" style={{ color: colors.primary }}>
            오늘
          </AppText>
        </Pressable>
        <AppText variant="caption" style={{ flex: 1, color: colors.muted }}>
          {dateLabel(selected)}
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
      {searching && (
        <Reveal style={{ gap: 8 }}>
          <AppTextInput
            autoFocus
            accessibilityLabel="일정 검색어"
            placeholder="제목, 장소, 메모 검색"
            value={query}
            onChangeText={type}
          />
          <AppText variant="caption" style={{ color: colors.muted }}>
            현재 보기 · {from} ~ {visible.at(-1)}
          </AppText>
        </Reveal>
      )}
      {jump && (
        <PickerDialog
          mode="month"
          label="연월 선택"
          zone={zone}
          value={selected}
          update={(value) => {
            if (validDay(value))
              pick((day) =>
                selectMonth(
                  day,
                  Number(value.slice(0, 4)),
                  Number(value.slice(5, 7)),
                ),
              );
          }}
          cancel={() => showJump(false)}
        />
      )}
      <Segments
        labels={modesList.map((m) => modes[m])}
        index={modesList.indexOf(mode)}
        select={(i) => chooseMode(modesList[i])}
      />
      {warning ? <AppText>{warning}</AppText> : null}
      {options && (
        <View style={{ gap: 8 }}>
          <AppText>시작 보기</AppText>
          <Row style={{ flexWrap: "wrap" }}>
            <AppChip
              label="마지막 보기"
              selected={display.initial === "last"}
              onPress={() => configure({ initial: "last" })}
            />
            {(Object.keys(modes) as Mode[]).map((m) => (
              <AppChip
                key={m}
                label={modes[m]}
                selected={display.initial === m}
                onPress={() => configure({ initial: m })}
              />
            ))}
          </Row>
          <Row style={{ flexWrap: "wrap" }}>
            {([0, 1] as const).map((start) => (
              <AppChip
                key={start}
                label={start ? "월요일 시작" : "일요일 시작"}
                selected={display.start === start}
                onPress={() => configure({ start })}
              />
            ))}
            <AppChip
              label="인접 월 표시"
              selected={display.adjacent}
              onPress={() => configure({ adjacent: !display.adjacent })}
            />
            <AppChip
              label="글자 대비 높이기"
              selected={display.contrast}
              onPress={() => configure({ contrast: !display.contrast })}
            />
          </Row>
          <AppText>월간 일정 간격</AppText>
          <Row style={{ flexWrap: "wrap" }}>
            {(Object.keys(density) as (keyof typeof density)[]).map(
              (spacing) => (
                <AppChip
                  key={spacing}
                  label={density[spacing]}
                  selected={display.spacing === spacing}
                  onPress={() => configure({ spacing })}
                />
              ),
            )}
          </Row>
        </View>
      )}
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
            accessibilityLabel={
              x === "DAYS" ? "개인" : x === "Task" ? "To-Do" : x
            }
            key={x}
            onPress={() => selectSource(x)}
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
                backgroundColor: x === filter ? colors.selected : "transparent",
                paddingVertical: 8,
                paddingHorizontal: 8,
                alignItems: "center",
              }}
            >
              <AppText
                variant={x === filter ? "label" : "caption"}
                style={{ color: x === filter ? colors.primary : colors.muted }}
              >
                {x === "DAYS" ? "개인" : x === "Task" ? "To-Do" : x}
              </AppText>
            </View>
          </Pressable>
        ))}
      </ScrollView>
      <SyncStatus showDisconnected={filter === "Google Calendar"} />
      {!term && mode !== "agenda" && (
        <Swipe move={move}>
          <Month {...grid} />
        </Swipe>
      )}
      <Row>
        <View style={{ flex: 1 }}>
          <SectionHeader>
            {term
              ? "검색 결과 " + list.length + "건"
              : mode === "agenda"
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
      {!term &&
        special[selected]?.map(({ item, mark }) => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            onPress={() => dd.open(item)}
            style={{
              backgroundColor: colors.secondary,
              borderRadius: 12,
              padding: 12,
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
      {!term && taskDays.has(selected) && (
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
      {offline && (
        <AppText>오프라인 · 일정이 최신 상태가 아닐 수 있습니다.</AppText>
      )}
      {invalid > 0 && (
        <AppText>
          날짜 또는 필수 정보가 잘못된 일정 {invalid}개를 제외했습니다.
        </AppText>
      )}
      {failure || error ? (
        <AppButton
          label={(error || "캘린더 불러오기 실패") + " · 다시 시도"}
          onPress={failure ? retry : invalidate}
        />
      ) : loading ? (
        snapshot?.key === key ? (
          <AppText>일정 갱신 중…</AppText>
        ) : (
          <AppSkeleton />
        )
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
        <View
          style={{
            paddingHorizontal: page.gutter,
            paddingTop: 8,
            paddingBottom: 4,
          }}
        >
          <Row style={{ gap: 0, flexWrap: "wrap" }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="연월 선택"
              onPress={() => {
                top.current?.scrollToOffset({ offset: 0, animated: false });
                showJump(true);
              }}
              style={{
                flexGrow: 1,
                flexShrink: 1,
                minHeight: 48,
                justifyContent: "center",
              }}
            >
              <Row style={{ gap: 4 }}>
                <AppText
                  accessibilityRole="header"
                  variant={page.narrow ? "h3" : page.compact ? "h2" : "h1"}
                >
                  {page.narrow
                    ? selected.slice(0, 7).replace("-", ". ")
                    : selected.slice(0, 4) +
                      "년 " +
                      Number(selected.slice(5, 7)) +
                      "월"}
                </AppText>
                <Feather name="chevron-down" size={16} color={colors.muted} />
              </Row>
            </Pressable>
            <AppIconButton
              icon={searching ? "x" : "search"}
              label={searching ? "검색 닫기" : "일정 검색"}
              onPress={() => {
                top.current?.scrollToOffset({ offset: 0, animated: false });
                search(!searching);
                type("");
              }}
            />
            <AppIconButton
              icon="sliders"
              label="표시 설정"
              onPress={() => {
                top.current?.scrollToOffset({ offset: 0, animated: false });
                showOptions((v) => !v);
              }}
            />
            <AddAction
              label="일정 추가"
              onPress={() => open({ date: selected, zone })}
            />
          </Row>
        </View>
        <FlatList
          ref={top}
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: page.gutter,
            paddingTop: 0,
            paddingBottom: inset + 24,
          }}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          data={list}
          keyExtractor={({ day, event }) => day + "/" + occurrenceKey(event)}
          renderItem={({ item }) => (
            <>
              {(term || mode === "agenda") && item.first && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => pick(item.day)}
                  style={{ minHeight: 48, justifyContent: "center" }}
                >
                  <SectionHeader>{dateLabel(item.day, true)}</SectionHeader>
                </Pressable>
              )}
              <EventLine event={item.event} zone={zone} />
            </>
          )}
          ListFooterComponent={
            term ? undefined : mode === "week" || mode === "day" ? (
              <Timeline {...grid} now={now} zone={zone} />
            ) : mode === "agenda" && !loading && !failure && !error ? (
              <AppButton
                label="다음 달 일정 보기"
                onPress={() => {
                  top.current?.scrollToOffset({ offset: 0, animated: false });
                  move(1);
                }}
              />
            ) : undefined
          }
          ListEmptyComponent={
            term && !loading && !failure && !error ? (
              <EmptyState
                icon="search"
                message="이 기간에 일치하는 일정이 없어요."
              />
            ) : !offline &&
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
      </View>
    </SafeAreaView>
  );
}
