import { usePage } from "@/components/Layout";
import { categoryLabel, eventColor } from "./presentation";
import { useSettings } from "../account/Settings";
import { formatClock } from "@/services/account/settings";
import { useCalendar } from "../calendar/Store";
import type { Occurrence } from "@/services/calendar/types";
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import Feather from "@expo/vector-icons/Feather";
import {
  AppText,
  AppSkeleton,
  Row,
  ErrorState,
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
        <View
          accessible
          accessibilityLabel="불러오는 중"
          style={{ gap: 12, paddingVertical: 8 }}
        >
          <AppSkeleton />
          <AppSkeleton />
        </View>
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
        <AppText variant="caption" style={{ color: colors.muted }}>
          {label}
        </AppText>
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
export function NextSchedule({
  event,
  zone,
  open,
}: {
  event: EventRow;
  zone: string;
  open: () => void;
}) {
  const { colors } = useTheme();
  const { narrow } = usePage();
  const {
    value: { hour12 },
  } = useSettings();
  const calendar = useCalendar();
  const stacked = narrow || hour12;
  const first = localClock(new Date(event.startsAt), zone);
  const last = localClock(new Date(event.endsAt), zone);
  const start = formatClock(first.time, hour12);
  const end =
    (last.date !== first.date
      ? last.date.slice(5).replace("-", ".") + " "
      : "") + formatClock(last.time, hour12);
  const category = categoryLabel(event);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        "다음 일정",
        start,
        event.title,
        end + " 종료",
        category,
      ]
        .filter(Boolean)
        .join(", ")}
      onPress={() =>
        event.google
          ? calendar.open({ date: first.date, event: event as Occurrence })
          : open()
      }
      style={({ pressed }) => ({
        borderRadius: 16,
        backgroundColor: colors.paper,
        paddingHorizontal: 16,
        paddingVertical: 12,
        gap: 4,
        opacity: pressed ? 0.82 : 1,
      })}
    >
      <Row>
        <AppText
          variant="label"
          style={{
            flex: 1,
            fontSize: 11,
            letterSpacing: 1.2,
            color: colors.primary,
          }}
        >
          NEXT SCHEDULE
        </AppText>
        <Feather name="arrow-up-right" color={colors.primary} size={16} />
      </Row>
      <View
        style={{
          flexDirection: stacked ? "column" : "row",
          gap: stacked ? 6 : 16,
          alignItems: stacked ? "stretch" : "center",
        }}
      >
        <AppText variant="h1" style={{ fontSize: 26, letterSpacing: -1 }}>
          {start}
        </AppText>
        <View
          style={{
            flex: stacked ? undefined : 1,
            gap: 2,
            borderLeftWidth: 3,
            borderColor: eventColor(event, colors),
            paddingLeft: 12,
          }}
        >
          <AppText variant="h3" numberOfLines={2}>
            {event.title}
          </AppText>
          <AppText variant="caption" style={{ color: colors.textSecondary }}>
            {[end + " 종료", category].filter(Boolean).join(" · ")}
          </AppText>
        </View>
      </View>
    </Pressable>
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
  const visible = expanded ? events : events.slice(0, 5);
  if (!events.length)
    return (
      <Row style={{ flexWrap: "wrap" }}>
        <AppText style={{ flex: 1, color: colors.muted }}>
          {upcoming ? "다가오는 일정이 없어요." : "등록된 일정이 없어요."}
        </AppText>
        {!upcoming && (
          <Link label="일정 추가" onPress={() => calendar.open({ date })} />
        )}
      </Row>
    );
  return (
    <View>
      {visible.map((event, index) => {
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
        const color = eventColor(event, colors);
        const details = [
          first !== last && first.slice(5) + " ~ " + last.slice(5),
          event.location,
          event.sourceName,
        ]
          .filter(Boolean)
          .join(" · ");
        const lastRow = index === visible.length - 1;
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
            style={{ minHeight: 52, flexDirection: "row", gap: 10 }}
          >
            <View
              style={{
                width: hour12 ? "30%" : 60,
                maxWidth: "30%",
                gap: 2,
                paddingVertical: 8,
              }}
            >
              <AppText
                variant="large"
                style={{
                  color: ended
                    ? colors.muted
                    : active
                      ? colors.primary
                      : colors.text,
                }}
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
            <View style={{ width: 12, alignItems: "center" }}>
              {!upcoming && visible.length > 1 && (
                <View
                  style={{
                    position: "absolute",
                    top: index === 0 ? 19 : 0,
                    bottom: lastRow ? undefined : 0,
                    height: lastRow ? 19 : undefined,
                    width: 1,
                    backgroundColor: colors.border,
                  }}
                />
              )}
              <View
                style={{
                  marginTop: 13,
                  width: 12,
                  height: 12,
                  borderRadius: 6,
                  borderWidth: active ? 0 : 2,
                  borderColor: colors.background,
                  backgroundColor: color,
                }}
              />
            </View>
            <View style={{ flex: 1, gap: 2, paddingVertical: 8 }}>
              <Row style={{ flexWrap: "wrap", gap: 6 }}>
                <AppText
                  variant="large"
                  style={{
                    color: ended ? colors.muted : colors.text,
                    flexShrink: 1,
                  }}
                >
                  {event.title}
                </AppText>
                {(active || ended) && (
                  <AppText
                    variant={active ? "label" : "caption"}
                    style={{ color: active ? colors.success : colors.muted }}
                  >
                    {active ? "진행 중" : "종료"}
                  </AppText>
                )}
              </Row>
              {(!upcoming || !!event.google) && !!details && (
                <AppText variant="caption" style={{ color: colors.muted }}>
                  {details}
                </AppText>
              )}
            </View>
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
