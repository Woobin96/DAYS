import {
  Platform,
  PanResponder,
  Pressable,
  View,
  useWindowDimensions,
} from "react-native";
import type { ReactNode } from "react";
import { Selection } from "@/components/Motion";
import { AppText, Row } from "@/components";
import { useTheme } from "@/theme";
import { weekdays, weekdayOf, dateLabel } from "@/utils/dates";
import { isHoliday, weekdayColor } from "@/services/calendar/dates";
import type { Occurrence } from "@/services/calendar/types";
import { weeks, occurrenceKey } from "@/services/calendar/layout";
import type { Display } from "@/storage/calendarDisplay";
import { useCalendar } from "./Store";

export function Swipe({
  children,
  move,
}: {
  children: ReactNode;
  move: (step: number) => void;
}) {
  const swipe = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) =>
      Math.abs(g.dx) > 15 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > 36) move(g.dx < 0 ? 1 : -1);
    },
  });
  return (
    <View
      {...swipe.panHandlers}
      style={{
        flexDirection: "column",
        ...Platform.select({ web: { touchAction: "pan-y" as const } }),
      }}
    >
      {children}
    </View>
  );
}
export type GridProps = {
  display: Display;
  reveal: (date: string) => void;
  taskDays?: Set<string>;
  special?: Record<string, unknown[]>;
  days: string[];
  selected: string;
  today: string;
  pick: (date: string) => void;
  byDay: Record<string, Occurrence[]>;
};
export function Month({
  special,
  taskDays,
  days,
  selected,
  today,
  pick,
  byDay,
  display,
  reveal,
}: GridProps) {
  const { colors } = useTheme();
  const { open } = useCalendar();
  const { width, height, fontScale } = useWindowDimensions();
  const step = Math.ceil(
    { normal: 23, wide: 30, dense: 19 }[display.spacing] *
      Math.min(1.35, Math.max(1, fontScale)),
  );
  const capacity = Math.max(
    1,
    Math.min(
      width >= 650 ? 6 : 4,
      Math.floor((height / Math.ceil(days.length / 7) - 70) / step),
    ),
  );
  const rows = weeks(days, byDay, capacity);
  return (
    <View>
      <Row style={{ gap: 0 }}>
        {days.slice(0, 7).map((d) => (
          <AppText
            key={d}
            variant="caption"
            style={{
              flex: 1,
              textAlign: "center",
              color: colors[weekdayColor(d)],
              paddingVertical: 8,
            }}
          >
            {weekdays[weekdayOf(d)]}
          </AppText>
        ))}
      </Row>
      {rows.map(({ dates, bars, hidden }) => (
        <View key={dates[0]} style={{ paddingBottom: 4 }}>
          <View style={{ flexDirection: "row" }}>
            {dates.map((date) => {
              const dim = date.slice(0, 7) !== selected.slice(0, 7);
              const chosen = date === selected;
              const current = date === today;
              const events = byDay[date] ?? [];
              const tasks = taskDays?.has(date);
              const hearts = special?.[date]?.length;
              if (dim && !display.adjacent)
                return <View key={date} style={{ flex: 1 }} />;
              return (
                <Pressable
                  key={date}
                  accessibilityRole="button"
                  accessibilityLabel={
                    dateLabel(date, true) +
                    (current ? ", 오늘" : "") +
                    ", 일정 " +
                    events.length +
                    "개" +
                    (tasks ? ", 할 일 있음" : "") +
                    (hearts ? ", 디데이 " + hearts + "개" : "")
                  }
                  accessibilityState={{ selected: chosen }}
                  onPress={() => pick(date)}
                  style={{
                    flex: 1,
                    minHeight: 48,
                    alignItems: "center",
                    opacity: dim ? 0.78 : 1,
                  }}
                >
                  <Selection
                    active={chosen}
                    style={{
                      borderRadius: 20,
                      minWidth: 32,
                      minHeight: 32,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: chosen ? colors.text : "transparent",
                      borderWidth: current ? 2 : 0,
                      borderColor: colors.accent,
                    }}
                  >
                    <AppText
                      variant="large"
                      maxFontSizeMultiplier={1.35}
                      style={{
                        color: chosen
                          ? colors.background
                          : current
                            ? colors.primary
                            : events.some(isHoliday)
                              ? colors.error
                              : colors[weekdayColor(date)],
                      }}
                    >
                      {Number(date.slice(-2))}
                    </AppText>
                  </Selection>
                  {(tasks || !!hearts) && (
                    <AppText
                      variant="caption"
                      numberOfLines={1}
                      style={{
                        color: hearts ? colors.primary : colors.success,
                      }}
                    >
                      {tasks ? "☑" : ""}
                      {hearts ? "♥" : ""}
                    </AppText>
                  )}
                </Pressable>
              );
            })}
          </View>
          <View
            style={{
              height: step * Math.max(0, ...bars.map((b) => b.lane + 1)),
            }}
          >
            {bars.map(({ event, left, right, lane }) => {
              const color =
                event.google?.color ?? colors[event.color ?? "primary"];
              return (
                <Pressable
                  key={occurrenceKey(event)}
                  accessibilityRole="button"
                  accessibilityLabel={event.title + " 상세"}
                  onPress={() => open({ date: dates[left], event })}
                  style={{
                    position: "absolute",
                    top: lane * step,
                    height: step - 2,
                    left: `${(100 * left) / dates.length}%`,
                    width: `${(100 * (right - left + 1)) / dates.length}%`,
                    backgroundColor: color + "1C",
                    borderLeftWidth: 3,
                    borderLeftColor: color,
                    borderRadius: 4,
                    paddingHorizontal: 2,
                    justifyContent: "center",
                    overflow: "hidden",
                  }}
                >
                  <AppText
                    variant="caption"
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.35}
                    style={{
                      color:
                        display.contrast || event.google ? colors.text : color,
                      lineHeight: 16,
                    }}
                  >
                    {event.shared ? "우리 · " : ""}
                    {event.title}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          {hidden.some(Boolean) && (
            <View style={{ flexDirection: "row" }}>
              {dates.map((date, i) =>
                hidden[i] ? (
                  <Pressable
                    key={date}
                    accessibilityRole="button"
                    onPress={() => reveal(date)}
                    accessibilityLabel={
                      dateLabel(date) +
                      " 숨긴 일정 " +
                      hidden[i] +
                      "개 포함 전체 보기"
                    }
                    style={{
                      flex: 1,
                      minHeight: 48,
                      justifyContent: "center",
                      alignItems: "center",
                    }}
                  >
                    <AppText variant="caption" numberOfLines={1}>
                      +{hidden[i]}
                    </AppText>
                  </Pressable>
                ) : (
                  <View key={date} style={{ flex: 1 }} />
                ),
              )}
            </View>
          )}
        </View>
      ))}
    </View>
  );
}
