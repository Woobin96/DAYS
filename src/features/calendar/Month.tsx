import {
  Platform,
  StyleSheet,
  PanResponder,
  Pressable,
  View,
  useWindowDimensions,
} from "react-native";
import type { ReactNode } from "react";
import { Selection } from "@/components/Motion";
import { gridMetrics, monthParts } from "@/services/calendar/grid";
import { brandColors } from "@/theme/tokens";
import { AppText, Row } from "@/components";
import { useTheme } from "@/theme";
import { weekdays, weekdayOf, dateLabel } from "@/utils/dates";
import { isHoliday, weekdayColor } from "@/services/calendar/dates";
import type { Occurrence } from "@/services/calendar/types";
import { weeks } from "@/services/calendar/layout";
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
  const compact = available === undefined;
  const month = compact ? undefined : selected.slice(0, 7);
  const outside = (date: string) => month !== undefined && date.slice(0, 7) !== month;
  const contentOpacity = (date: string) => outside(date) ? 0.25 : 1;
  return (
    <View
      style={{
        marginHorizontal: available === undefined ? 0 : -8,
        overflow: "hidden",
      }}
    >
      <Row
        style={{
          gap: 0,
          height: header,
          borderBottomWidth: 1,
          borderColor: colors.calendarWeek,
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
              borderBottomWidth: 1,
              borderColor: row === rows.length - 1 ? "transparent" : colors.calendarWeek,
            }}
          >
            <View style={{ flexDirection: "row", flex: 1 }}>
              {dates.map((date, i) => {
                const dim = outside(date);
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
                      flex: 1,
                      alignItems: "center",
                      paddingTop: 3,
                      opacity: contentOpacity(date),
                    }}
                  >
                    <Selection
                      active={chosen}
                      style={{
                        width: dateHeight - 6,
                        height: dateHeight - 6,
                        borderRadius: dateHeight,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: current && !dim
                          ? colors.accent
                          : chosen ? colors.selected : "transparent",
                      }}
                    >
                      <AppText
                        variant="large"
                        numberOfLines={1}
                        maxFontSizeMultiplier={1.5}
                        style={{
                          fontSize: 14,
                          lineHeight: 18,
                          letterSpacing: 0,
                          includeFontPadding: false,
                          color: current && !dim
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
                      style={{ position: "absolute", right: 3, top: 6, gap: 3 }}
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
            {/* Separate rules stay at full opacity even when adjacent dates are hidden. */}
            {dates.slice(1).map((date, i) => (
              <View
                key={date}
                pointerEvents="none"
                style={{
                  position: "absolute",
                  top: 3,
                  bottom: 3,
                  left: `${(100 * (i + 1)) / dates.length}%`,
                  width: StyleSheet.hairlineWidth,
                  backgroundColor: colors.calendarDay,
                }}
              />
            ))}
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
                    opacity: contentOpacity(date),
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
            {bars.map(({ key, event, left, right, lane }) => {
              const color = event.google?.color ?? colors[event.color ?? "primary"];
              const parts = monthParts(dates, left, right, month);
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={event.title + " 상세"}
                  onPress={() => open({ date: dates[left], event })}
                  style={{
                    position: "absolute",
                    top: dateHeight + lane * step,
                    height: step - (display.spacing === "wide" ? 3 : 2),
                    left: `${(100 * left) / dates.length}%`,
                    right: `${(100 * (dates.length - 1 - right)) / dates.length}%`,
                    flexDirection: "row",
                    marginHorizontal: 1.5,
                    borderRadius: 4,
                    overflow: "hidden",
                    backgroundColor: colors.calendarBackground,
                  }}
                >
                  {parts.map((part, i) => (
                    <View
                      key={i}
                      style={{
                        flex: part.days,
                        minWidth: 0,
                        justifyContent: "center",
                        opacity: part.outside ? 0.25 : 1,
                      }}
                    >
                      <View style={{
                        ...StyleSheet.absoluteFill,
                        backgroundColor: color,
                        opacity: display.contrast ? 0.07 : 0.14,
                      }} />
                      {i === 0 && (
                        <View style={{
                          position: "absolute", top: 2, bottom: 2, left: 1,
                          width: 2, borderRadius: 1, backgroundColor: color,
                        }} />
                      )}
                      {(!part.outside || parts.length === 1) && (
                        <AppText
                          variant={display.contrast ? "label" : "large"}
                          numberOfLines={1}
                          ellipsizeMode="tail"
                          maxFontSizeMultiplier={1.5}
                          style={{
                            fontSize: 11,
                            lineHeight: 15,
                            paddingLeft: i === 0 ? 5 : 3,
                            paddingRight: 2,
                            includeFontPadding: false,
                          }}
                        >
                          {event.shared ? "우리 · " : ""}
                          {event.title}
                        </AppText>
                      )}
                    </View>
                  ))}
                </Pressable>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}
