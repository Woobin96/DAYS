import {
  Platform,
  PanResponder,
  Pressable,
  View,
  useWindowDimensions,
} from "react-native";
import type { ReactNode } from "react";
import { AppText, Row } from "@/components";
import { useTheme } from "@/theme";
import { weekdays, weekdayOf, dateLabel } from "@/utils/dates";
import { isHoliday, weekdayColor } from "@/services/calendar/dates";
import type { Occurrence } from "@/services/calendar/types";
import { eventDays } from "@/services/dashboard";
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
}: GridProps) {
  const { colors } = useTheme();
  const { zone } = useCalendar();
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 510;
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
              paddingVertical: 12,
            }}
          >
            {weekdays[weekdayOf(d)]}
          </AppText>
        ))}
      </Row>
      {days
        .filter((_, i) => i % 7 === 0)
        .map((start, i) => (
          <View
            key={start}
            style={{
              flexDirection: "row",
              borderTopWidth: 1,
              borderColor: colors.border,
            }}
          >
            {days.slice(i * 7, i * 7 + 7).map((date) => {
              const events = byDay[date] ?? [];
              const chosen = date === selected;
              const current = date === today;
              const dim = date.slice(0, 7) !== selected.slice(0, 7);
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
                    (taskDays?.has(date) ? ", 할 일 있음" : "") +
                    (special?.[date]
                      ? ", 디데이 " + special[date].length + "개"
                      : "")
                  }
                  accessibilityState={{ selected: chosen }}
                  onPress={() => pick(date)}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    minHeight: compact ? 62 : 88,
                    paddingVertical: 4,
                    alignItems: "center",
                    opacity: dim ? 0.52 : 1,
                  }}
                >
                  <View
                    style={{
                      borderRadius: 20,
                      minWidth: 32,
                      minHeight: 32,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: chosen
                        ? colors.primary
                        : colors.background,
                      borderWidth: 1,
                      borderColor:
                        current || chosen ? colors.primary : colors.background,
                    }}
                  >
                    <AppText
                      variant="large"
                      maxFontSizeMultiplier={1.35}
                      style={{
                        color: chosen
                          ? colors.onPrimary
                          : current
                            ? colors.primary
                            : dim
                              ? colors.muted
                              : events.some(isHoliday)
                                ? colors.error
                                : colors[weekdayColor(date)],
                      }}
                    >
                      {Number(date.slice(-2))}
                    </AppText>
                  </View>
                  <View
                    style={{
                      width: "100%",
                      flexDirection: compact ? "row" : "column",
                      flexWrap: compact ? "wrap" : "nowrap",
                      gap: 2,
                      alignItems: "center",
                      justifyContent: "center",
                      marginTop: 4,
                    }}
                  >
                    {taskDays?.has(date) && (
                      <AppText
                        variant="caption"
                        style={{ color: colors.success, lineHeight: 14 }}
                      >
                        ☑
                      </AppText>
                    )}
                    {special?.[date] && (
                      <AppText
                        style={{ color: colors.primary, lineHeight: 14 }}
                        variant="caption"
                      >
                        ♥
                      </AppText>
                    )}
                    {events.slice(0, 2).map((e) => {
                      const color =
                        e.google?.color ?? colors[e.color ?? "primary"];
                      const span = eventDays(e, zone)!;
                      if (compact)
                        return (
                          <View
                            key={e.id}
                            style={{
                              width: 5,
                              height: 5,
                              borderRadius: 3,
                              backgroundColor: color,
                            }}
                          />
                        );
                      return (
                        <View
                          key={e.id}
                          style={{
                            width: "100%",
                            paddingHorizontal: 3,
                            backgroundColor: color + "24",
                            borderTopLeftRadius: span.first === date ? 4 : 0,
                            borderBottomLeftRadius: span.first === date ? 4 : 0,
                            borderTopRightRadius: span.last === date ? 4 : 0,
                            borderBottomRightRadius: span.last === date ? 4 : 0,
                          }}
                        >
                          <AppText
                            variant="caption"
                            numberOfLines={1}
                            style={{ color }}
                          >
                            {e.shared ? "우리 · " : ""}
                            {e.title}
                          </AppText>
                        </View>
                      );
                    })}
                    {events.length > 2 && (
                      <AppText
                        maxFontSizeMultiplier={1.1}
                        variant="caption"
                        style={{ color: colors.muted, flexShrink: 1 }}
                      >
                        +{events.length - 2}
                      </AppText>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
    </View>
  );
}
