import { Selection, Reveal } from "@/components/Motion";
import { useSettings } from "../account/Settings";
import { formatClock } from "@/services/account/settings";
import { useState } from "react";
import { PanResponder, Pressable, View, Platform } from "react-native";
import Feather from "@expo/vector-icons/Feather";
import {
  Row,
  AppText,
  AppIconButton,
  AppSkeleton,
  ErrorState,
  AppButton,
} from "@/components";
import { useTheme } from "@/theme";
import { priorities, type TaskRow } from "@/services/task/model";
import { overdue, progress } from "@/services/task/logic";
import { useTasks, useTodayTasks } from "./Store";

export function Progress({
  rows,
  day,
  compact = false,
}: {
  rows: TaskRow[];
  day: string;
  compact?: boolean;
}) {
  const { colors } = useTheme();
  const { total, done, percent } = progress(rows, day);
  return (
    <View style={{ gap: 8 }}>
      <Row
        style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 4 }}
      >
        <View style={{ gap: 4 }}>
          {!compact && <AppText variant="h3">오늘 할 일</AppText>}
          <AppText style={{ color: colors.muted }}>
            {done} / {total} 완료 · {total - done}개 남음
          </AppText>
        </View>
        <AppText
          variant={compact ? "large" : "display"}
          style={{ color: colors.text, letterSpacing: -0.8 }}
        >
          {percent}%
        </AppText>
      </Row>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: percent }}
        style={{
          height: compact ? 4 : 6,
          backgroundColor: colors.border,
          borderRadius: 6,
          overflow: "hidden",
        }}
      >
        <View
          style={{
            height: "100%",
            width: `${percent}%`,
            backgroundColor: percent === 100 ? colors.success : colors.accent,
            borderRadius: 6,
          }}
        />
      </View>
    </View>
  );
}
export function TaskLine({
  item,
  compact = false,
  homeDate,
}: {
  item: TaskRow;
  homeDate?: string;
  compact?: boolean;
}) {
  const { colors } = useTheme();
  const {
    value: { hour12 },
  } = useSettings();
  const { check, open, pending, now, lists } = useTasks();
  const [actions, menu] = useState(false);
  const home = !!homeDate;
  const checkedColor = home ? colors.primary : colors.text;
  const done = !!item.completed_at;
  const late = overdue(item, now);
  const list = lists.find((l) => l.id === item.list_id);
  const tone =
    colors[
      (
        {
          urgent: "error",
          high: "primary",
          normal: "muted",
          low: "blue",
        } as const
      )[item.priority]
    ];
  const flag = (
    {
      urgent: "alert-circle",
      high: "chevrons-up",
      normal: "minus",
      low: "chevrons-down",
    } as const
  )[item.priority];
  const sub = item.subitems.length;
  const detail = () => open({ kind: "detail", row: item });
  const swipe = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) =>
      Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
    onPanResponderRelease: (_, g) => {
      if (g.dx > 50 && !pending) check(item);
      else if (g.dx < -42) menu(true);
    },
  });
  return (
    <Reveal
      {...(Platform.OS === "android" ? swipe.panHandlers : {})}
      style={{ borderBottomWidth: home ? 0 : 1, borderColor: colors.border }}
    >
      <Row style={{ gap: 2, alignItems: "flex-start" }}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={item.title + " 완료"}
          accessibilityState={{ checked: done, disabled: !!pending }}
          aria-checked={done}
          disabled={!!pending}
          onPress={() => check(item)}
          style={{
            width: 48,
            minHeight: home ? 48 : 56,
            alignItems: "center",
            justifyContent: "center",
            marginLeft: -8,
          }}
        >
          <Selection
            active={done}
            style={{
              alignItems: "center",
              justifyContent: "center",
              width: 24,
              height: 24,
              borderRadius: home ? 7 : 12,
              borderWidth: 1.7,
              borderColor: done ? checkedColor : colors.muted,
              backgroundColor: done ? checkedColor : colors.background,
            }}
          >
            {done && (
              <Feather
                name="check"
                color={home ? colors.onPrimary : colors.background}
                size={16}
              />
            )}
          </Selection>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={item.title + " 상세"}
          onPress={detail}
          onLongPress={() => menu(true)}
          style={{
            flex: 1,
            gap: home ? 2 : 4,
            paddingVertical: home ? 8 : 12,
            minHeight: home ? 48 : 52,
            justifyContent: home ? "center" : "flex-start",
          }}
        >
          <AppText
            variant="large"
            numberOfLines={2}
            style={{
              color: done ? colors.muted : colors.text,
              textDecorationLine: done ? "line-through" : "none",
            }}
          >
            {item.title}
          </AppText>
          {home ? (
            <TaskMeta item={item} date={homeDate} late={late} hour12={hour12} />
          ) : (
            <Row style={{ gap: 8, flexWrap: "wrap" }}>
              <AppText
                variant="caption"
                style={{ color: late ? colors.error : colors.muted }}
              >
                {late ? "기한 지남 · " : ""}
                {item.due_date?.replaceAll("-", ".") ?? "날짜 없음"}
                {item.due_time ? " " + formatClock(item.due_time, hour12) : ""}
              </AppText>
              <Row style={{ gap: 4 }}>
                <Feather name={flag} color={tone} size={13} />
                <AppText variant="caption" style={{ color: tone }}>
                  {priorities[item.priority]}
                </AppText>
              </Row>
              {list && (
                <AppText
                  variant="caption"
                  style={{ color: colors[list.color] }}
                >
                  {list.icon} {list.name}
                </AppText>
              )}
              {!!item.day && (
                <Feather
                  name="repeat"
                  size={14}
                  accessibilityLabel="반복"
                  color={colors.muted}
                />
              )}
              {!!item.description && (
                <Feather
                  name="file-text"
                  accessibilityLabel="메모"
                  size={14}
                  color={colors.muted}
                />
              )}
              {!!sub && (
                <AppText variant="caption" style={{ color: colors.muted }}>
                  ☑ {item.subitems.filter((s) => s.done).length}/{sub}
                </AppText>
              )}
            </Row>
          )}
        </Pressable>
        {!compact && (
          <AppIconButton
            label={item.title + " 메뉴"}
            icon="more-horizontal"
            onPress={() => menu(!actions)}
          />
        )}
      </Row>
      {actions && (
        <Row
          style={{
            justifyContent: "flex-end",
            flexWrap: "wrap",
            paddingBottom: 8,
          }}
        >
          <AppButton
            label="순서 변경"
            onPress={() => {
              menu(false);
              open({ kind: "edit", row: item });
            }}
          />
          <AppButton
            label="수정 · 삭제"
            onPress={() => {
              menu(false);
              detail();
            }}
          />
          <AppIconButton
            label="메뉴 닫기"
            icon="x"
            onPress={() => menu(false)}
          />
        </Row>
      )}
    </Reveal>
  );
}
function TaskMeta({
  item,
  date,
  late,
  hour12,
}: {
  item: TaskRow;
  date: string;
  late: boolean;
  hour12: boolean;
}) {
  const { colors } = useTheme();
  const meta = [
    late && "기한 지남",
    item.due_date !== date && item.due_date?.replaceAll("-", "."),
    item.due_time && formatClock(item.due_time, hour12),
    item.priority !== "normal" && priorities[item.priority],
    item.day && "반복",
    item.description && "메모",
    !!item.subitems.length &&
      "하위 " +
        item.subitems.filter((s) => s.done).length +
        "/" +
        item.subitems.length,
  ]
    .filter(Boolean)
    .join(" · ");
  return meta ? (
    <AppText
      variant="caption"
      style={{ color: late ? colors.error : colors.muted }}
    >
      {meta}
    </AppText>
  ) : null;
}
export function TaskFailure({ retry }: { retry: () => void }) {
  return (
    <View style={{ gap: 8 }}>
      <ErrorState message="할 일을 불러오지 못했어요." />
      <AppButton label="다시 시도" onPress={retry} />
    </View>
  );
}
export function SelectedTasks({ date }: { date: string }) {
  const result = useTodayTasks(date);
  return <TodayTasks date={date} result={result} />;
}

export function TodayTasks({
  date,
  result,
}: {
  date: string;
  result: ReturnType<typeof useTodayTasks>;
}) {
  const { today, now } = useTasks();
  const { colors } = useTheme();
  const { rows, failed, retry } = result;
  const due = rows?.filter((r) => r.due_date === date) ?? [];
  const past =
    rows?.filter(
      (r) => r.due_date !== date && date === today && overdue(r, now),
    ) ?? [];
  const sorted = [
    ...past.sort((a, b) => b.due_date!.localeCompare(a.due_date!)),
    ...due.sort(
      (a, b) =>
        Number(!!a.completed_at) - Number(!!b.completed_at) ||
        (a.due_time ?? "24").localeCompare(b.due_time ?? "24"),
    ),
  ];
  const [limit, more] = useState(5);
  const tally = progress(due, date);
  return (
    <View style={{ gap: 8 }}>
      {failed && <TaskFailure retry={retry} />}
      {!rows && !failed && (
        <>
          <AppSkeleton />
          <AppSkeleton />
        </>
      )}
      {!failed && tally.total > 0 && (
        <AppText variant="caption" style={{ color: colors.muted }}>
          {tally.done} / {tally.total} 완료 · {tally.percent}%
        </AppText>
      )}
      {!!past.length && (
        <AppText>이전 마감일을 넘긴 할 일 {past.length}개</AppText>
      )}
      {!failed && rows && !sorted.length && (
        <AppText style={{ color: colors.muted }}>
          예정된 할 일이 없어요.
        </AppText>
      )}
      {sorted.slice(0, limit).map((r) => (
        <TaskLine key={r.key} item={r} compact homeDate={date} />
      ))}
      {sorted.length > 5 && (
        <AppButton
          label={
            limit >= sorted.length ? "접기" : "더 보기 (" + sorted.length + ")"
          }
          onPress={() => more(limit >= sorted.length ? 5 : limit + 10)}
        />
      )}
    </View>
  );
}
