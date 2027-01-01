import {
  Platform,
  PanResponder,
  Pressable,
  View,
  useWindowDimensions,
} from "react-native";
import type { ReactNode } from "react";
import { Selection } from "@/components/Motion";
import { gridMetrics } from "@/services/calendar/grid";
import { brandColors } from "@/theme/tokens";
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
  available,
}: GridProps & { available?: number }) {
  const { colors } = useTheme();
  const { open } = useCalendar();
  const { fontScale } = useWindowDimensions();
  const {
    header,
    date: dateHeight,
    step,
    height,
    capacity,
  } = gridMetrics(
    available,
    Math.ceil(days.length / 7),
    fontScale,
    display.spacing,
  );
  const rows = weeks(days, byDay, capacity, true);
  const line = colors.calendarGrid;
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: line,
        marginHorizontal: available === undefined ? 0 : -8,
        overflow: "hidden",
      }}
    >
      <Row
        style={{
          gap: 0,
          height: header,
          borderBottomWidth: 1,
          borderColor: line,
        }}
      >
        {days.slice(0, 7).map((d) => (
          <AppText
            key={d}
            variant="label"
            maxFontSizeMultiplier={1.5}
            style={{
              flex: 1,
              textAlign: "center",
              color: colors[weekdayColor(d)],
            }}
          >
            {weekdays[weekdayOf(d)]}
          </AppText>
        ))}
      </Row>
      {rows.map(({ dates, bars, hidden }, row) => {
        const last = dates.map(() => -1);
        for (const bar of bars)
          for (let i = bar.left; i <= bar.right; i++)
            last[i] = Math.max(last[i], bar.lane);
        const compact = available === undefined;
        const occupied = Math.max(
          0,
          ...last.map((end, i) => end + 1 + Number(!!hidden[i])),
        );
        return (
          <View
            key={dates[0]}
            style={{
              height: compact
                ? Math.max(48, dateHeight + occupied * step + 1)
                : height,
              borderBottomWidth: row === rows.length - 1 ? 0 : 1,
              borderColor: line,
            }}
          >
            <View style={{ flexDirection: "row", flex: 1 }}>
              {dates.map((date, i) => {
                const dim =
                  !compact && date.slice(0, 7) !== selected.slice(0, 7);
                const chosen = date === selected,
                  current = date === today;
                const events = byDay[date] ?? [],
                  tasks = taskDays?.has(date),
                  hearts = special?.[date]?.length;
                const cell = {
                  flex: 1,
                  borderLeftWidth: i ? 1 : 0,
                  borderColor: line,
                };
                if (dim && !display.adjacent)
                  return <View key={date} style={cell} />;
                return (
                  <Pressable
                    key={date}
                    accessibilityRole="button"
                    accessibilityState={{ selected: chosen }}
                    accessibilityLabel={
                      dateLabel(date, true) +
                      (current ? ", 오늘" : "") +
                      ", 일정 " +
                      events.length +
                      "개" +
                      (tasks ? ", 할 일 있음" : "") +
                      (hearts ? ", 디데이 " + hearts + "개" : "")
                    }
                    onPress={() => pick(date)}
                    style={{
                      ...cell,
                      alignItems: "center",
                      paddingTop: 1,
                      backgroundColor: chosen ? colors.selected : undefined,
                    }}
                  >
                    <Selection
                      active={chosen}
                      style={{
                        width: dateHeight - 2,
                        height: dateHeight - 2,
                        borderRadius: dateHeight,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: current
                          ? colors.accent
                          : "transparent",
                        borderWidth: chosen ? 1.5 : 0,
                        borderColor: current ? colors.text : colors.primary,
                        opacity: dim && !current ? 0.55 : 1,
                      }}
                    >
                      <AppText
                        variant="label"
                        numberOfLines={1}
                        maxFontSizeMultiplier={1.5}
                        style={{
                          lineHeight: 17,
                          color: current
                            ? brandColors.midnight
                            : events.some(isHoliday)
                              ? colors.error
                              : colors[weekdayColor(date)],
                        }}
                      >
                        {Number(date.slice(-2))}
                      </AppText>
                    </Selection>
                    <View
                      style={{ position: "absolute", right: 2, top: 4, gap: 3 }}
                    >
                      {tasks && (
                        <View
                          style={{
                            width: 5,
                            height: 5,
                            borderRadius: 1,
                            backgroundColor: colors.success,
                          }}
                        />
                      )}
                      {!!hearts && (
                        <View
                          style={{
                            width: 5,
                            height: 5,
                            borderRadius: 3,
                            backgroundColor: colors.primary,
                          }}
                        />
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </View>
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
                    position: "absolute",
                    top: dateHeight + (last[i] + 1) * step,
                    bottom: 0,
                    left: `${(100 * i) / dates.length}%`,
                    width: `${100 / dates.length}%`,
                    alignItems: "center",
                  }}
                >
                  <AppText
                    variant="label"
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.5}
                    style={{
                      color: colors.primary,
                      fontSize: 12,
                      lineHeight: 16,
                    }}
                  >
                    +{hidden[i]}
                  </AppText>
                </Pressable>
              ) : null,
            )}
            {/* Paint an opaque base over cell dividers before tinting a continuous span. */}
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
                    top: dateHeight + lane * step,
                    height: step - (display.spacing === "wide" ? 3 : 2),
                    left: `${(100 * left) / dates.length}%`,
                    right: `${(100 * (dates.length - 1 - right)) / dates.length}%`,
                    marginHorizontal: 1,
                    borderRadius: 3,
                    overflow: "hidden",
                    backgroundColor: colors.background,
                  }}
                >
                  <View
                    style={{
                      flex: 1,
                      backgroundColor: color + (display.contrast ? "10" : "26"),
                      borderLeftWidth: 2,
                      borderLeftColor: color,
                      justifyContent: "center",
                      paddingHorizontal: 2,
                    }}
                  >
                    <AppText
                      variant={display.contrast ? "label" : "caption"}
                      numberOfLines={1}
                      ellipsizeMode="tail"
                      maxFontSizeMultiplier={1.5}
                      style={{
                        fontSize: 12,
                        lineHeight: 15,
                        includeFontPadding: false,
                      }}
                    >
                      {event.shared ? "우리 · " : ""}
                      {event.title}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}
