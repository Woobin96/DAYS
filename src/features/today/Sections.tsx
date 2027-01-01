import { useSettings } from "../account/Settings";
import { formatClock } from "@/services/account/settings";
import { useCalendar } from "../calendar/Store";
import type { Occurrence } from "@/services/calendar/types";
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
import { eventDays, type EventRow } from "@/services/dashboard";
import { localClock, weekdayOf, weekdays } from "@/utils/dates";
import { useTheme } from "@/theme";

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
  const calendar = useCalendar();
  const {
    value: { hour12 },
  } = useSettings();
  const [expanded, expand] = useState(false);
  if (!events.length)
    return (
      <View style={{ gap: 4, borderTopWidth: 1, borderColor: colors.border }}>
        <EmptyState
          icon="calendar"
          message={
            upcoming ? "다가오는 일정이 없어요." : "등록된 일정이 없어요."
          }
        />
        {!upcoming && (
          <Link label="일정 추가" onPress={() => calendar.open({ date })} />
        )}
      </View>
    );
  return (
    <View style={{ borderTopWidth: 1, borderColor: colors.border }}>
      {events.slice(0, expanded ? undefined : 5).map((event) => {
        const span = eventDays(event, zone);
        if (!span) return null;
        const { first, last } = span;
        const start = event.allDay
          ? "종일"
          : formatClock(
              localClock(new Date(event.startsAt), zone).time,
              hour12,
            );
        const end = event.allDay
          ? ""
          : formatClock(localClock(new Date(event.endsAt), zone).time, hour12);
        const active =
          !upcoming &&
          !event.allDay &&
          Date.parse(event.startsAt) <= now.getTime() &&
          now.getTime() < Date.parse(event.endsAt);
        const ended =
          !upcoming &&
          !event.allDay &&
          Date.parse(event.endsAt) <= now.getTime();
        const color = event.google?.color ?? colors[event.color ?? "blue"];
        return (
          <Pressable
            key={event.id}
            accessibilityRole="button"
            accessibilityHint={
              event.google ? "Google 일정 상세" : "Calendar에서 날짜 열기"
            }
            onPress={() =>
              event.google
                ? calendar.open({ date: first, event: event as Occurrence })
                : open(upcoming ? first : date)
            }
            style={{
              paddingVertical: 12,
              minHeight: 56,
              borderBottomWidth: 1,
              borderColor: colors.border,
            }}
          >
            <Row>
              <View style={{ minWidth: 56, maxWidth: "32%", gap: 4 }}>
                <AppText
                  variant="large"
                  style={{ color: ended ? colors.muted : colors.text }}
                >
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
                {(!upcoming || !!event.google) &&
                  (first !== last ||
                    !!event.location ||
                    !!event.sourceName) && (
                    <AppText variant="caption" style={{ color: colors.muted }}>
                      {[
                        first !== last &&
                          first.slice(5) + " ~ " + last.slice(5),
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
    </View>
  );
}
