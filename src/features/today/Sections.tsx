import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import Feather from "@expo/vector-icons/Feather";
import {
  AppCard,
  AppText,
  AppSkeleton,
  Row,
  ErrorState,
  EmptyState,
  SectionHeader,
} from "@/components";
import { completion, eventDays, type EventRow } from "@/services/dashboard";
import { localClock, weekdayOf, weekdays } from "@/utils/dates";
import { useTheme } from "@/theme";
import type { Task } from "@/types/domain";

type Result<T> = {
  data?: T;
  loading: boolean;
  error?: boolean;
  retry: () => void;
};
export function SectionData<T>({
  result,
  children,
}: {
  result: Result<T>;
  children: (data: T) => ReactNode;
}) {
  return (
    <View style={{ gap: 8 }}>
      {result.error && (
        <Row style={{ flexWrap: "wrap" }}>
          <View style={{ flex: 1 }}>
            <ErrorState message="불러오지 못했어요." />
          </View>
          <Link label="다시 시도" onPress={result.retry} />
        </Row>
      )}
      {result.data !== undefined ? (
        children(result.data)
      ) : result.loading ? (
        <AppCard accessibilityLabel="불러오는 중">
          <AppSkeleton />
          <AppSkeleton />
        </AppCard>
      ) : null}
    </View>
  );
}
function Link({
  label,
  onPress,
  hint,
}: {
  label: string;
  onPress: () => void;
  hint?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={hint}
      onPress={onPress}
      style={{ minHeight: 48, minWidth: 48, justifyContent: "center" }}
    >
      <Row style={{ gap: 4 }}>
        <AppText style={{ color: colors.muted }}>{label}</AppText>
        <Feather name="chevron-right" color={colors.muted} size={15} />
      </Row>
    </Pressable>
  );
}
export function Heading({
  title,
  open,
  hint,
}: {
  title: string;
  open?: () => void;
  hint?: string;
}) {
  return (
    <Row style={{ minHeight: 48 }}>
      <View style={{ flex: 1 }}>
        <SectionHeader>{title}</SectionHeader>
      </View>
      {open && <Link label="전체보기" onPress={open} hint={hint} />}
    </Row>
  );
}
export function Schedule({
  events,
  date,
  now,
  zone,
  open,
  upcoming = false,
}: {
  events: EventRow[];
  date: string;
  now: Date;
  zone: string;
  open: (date: string) => void;
  upcoming?: boolean;
}) {
  const { colors } = useTheme();
  const [expanded, expand] = useState(false);
  if (!events.length)
    return (
      <AppCard>
        <EmptyState
          icon="calendar"
          message={
            upcoming ? "다가오는 일정이 없어요." : "등록된 일정이 없어요."
          }
        />
      </AppCard>
    );
  return (
    <AppCard style={{ gap: 0, paddingVertical: 8 }}>
      {events.slice(0, expanded ? undefined : 5).map((event) => {
        const span = eventDays(event, zone);
        if (!span) return null;
        const { first, last } = span;
        const start = event.allDay
          ? "종일"
          : localClock(new Date(event.startsAt), zone).time;
        const end = event.allDay
          ? ""
          : localClock(new Date(event.endsAt), zone).time;
        const active =
          !upcoming &&
          !event.allDay &&
          Date.parse(event.startsAt) <= now.getTime() &&
          now.getTime() < Date.parse(event.endsAt);
        const ended =
          !upcoming &&
          !event.allDay &&
          Date.parse(event.endsAt) <= now.getTime();
        const color = colors[event.color ?? "blue"];
        return (
          <Pressable
            key={event.id}
            accessibilityRole="button"
            accessibilityHint="Calendar에서 날짜 열기"
            onPress={() => open(upcoming ? first : date)}
            style={{ paddingVertical: 12 }}
          >
            <Row>
              <View style={{ minWidth: 48, maxWidth: "32%", gap: 4 }}>
                <AppText style={{ color: ended ? colors.muted : colors.text }}>
                  {upcoming
                    ? Number(first.slice(5, 7)) +
                      "." +
                      Number(first.slice(8)) +
                      " " +
                      weekdays[weekdayOf(first)]
                    : start}
                </AppText>
                {(upcoming || !event.allDay) && (
                  <AppText variant="caption" style={{ color: colors.muted }}>
                    {upcoming ? start : end}
                  </AppText>
                )}
              </View>
              <View
                style={{
                  width: 3,
                  alignSelf: "stretch",
                  backgroundColor: color,
                  borderRadius: 4,
                }}
              />
              <View style={{ flex: 1, gap: 4 }}>
                <AppText
                  variant="large"
                  style={{ color: ended ? colors.muted : colors.text }}
                >
                  {event.title}
                </AppText>
                {!upcoming && (
                  <AppText variant="caption" style={{ color: colors.muted }}>
                    {[
                      first !== last && first.slice(5) + " ~ " + last.slice(5),
                      event.location,
                      event.sourceName,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </AppText>
                )}
              </View>
              {(active || ended) && (
                <AppText
                  variant="caption"
                  style={{
                    color: active ? colors.success : colors.muted,
                    maxWidth: "24%",
                  }}
                >
                  {active ? "진행 중" : "종료"}
                </AppText>
              )}
            </Row>
          </Pressable>
        );
      })}
      {events.length > 5 && (
        <Link
          label={expanded ? "접기" : "전체보기 (" + events.length + ")"}
          onPress={() => expand(!expanded)}
        />
      )}
    </AppCard>
  );
}
export function Tasks({
  tasks: rows,
  onToggle,
  zone,
}: {
  tasks: Task[];
  onToggle?: (task: Task) => void;
  zone: string;
}) {
  const { colors } = useTheme();
  const { count, total, percent } = completion(rows);
  if (!total)
    return (
      <AppCard>
        <EmptyState
          icon="check-square"
          message="오늘의 작은 목표를 만들어 보세요."
        />
      </AppCard>
    );
  return (
    <AppCard style={{ gap: 4 }}>
      <Row>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: percent }}
          style={{
            flex: 1,
            height: 6,
            borderRadius: 4,
            backgroundColor: colors.border,
          }}
        >
          <View
            style={{
              width: `${percent}%`,
              height: 6,
              borderRadius: 4,
              backgroundColor: colors.success,
            }}
          />
        </View>
        <AppText style={{ color: colors.muted }}>
          {count} / {total} 완료
        </AppText>
      </Row>
      {rows.map((task) => (
        <Pressable
          key={task.id}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: task.completed, disabled: !onToggle }}
          disabled={!onToggle}
          onPress={() => onToggle?.(task)}
          style={{ minHeight: 48, justifyContent: "center" }}
        >
          <Row>
            <Feather
              name={task.completed ? "check-square" : "square"}
              size={20}
              color={task.completed ? colors.success : colors.muted}
            />
            <AppText
              variant="large"
              style={{
                flex: 1,
                textDecorationLine: task.completed ? "line-through" : "none",
                color: task.completed ? colors.muted : colors.text,
              }}
            >
              {task.title}
            </AppText>
            {task.priority === "high" && (
              <Feather
                name="flag"
                accessibilityLabel="중요"
                color={colors.primary}
                size={16}
              />
            )}
            {!!task.dueAt && (
              <AppText variant="caption" style={{ color: colors.muted }}>
                {localClock(new Date(task.dueAt), zone).time}
              </AppText>
            )}
          </Row>
        </Pressable>
      ))}
    </AppCard>
  );
}
