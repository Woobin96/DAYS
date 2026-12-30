import { useMemo } from "react";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { timeAxis } from "@/services/calendar/dates";
import { AppText } from "@/components";
import { useTheme } from "@/theme";
import { dateLabel } from "@/utils/dates";
import { columns, occurrenceKey } from "@/services/calendar/layout";
import { useCalendar } from "./Store";
import type { GridProps } from "./Month";

export function Timeline({ days, byDay, today, now, zone, display, pick }: GridProps & {
  now: Date; zone: string;
}) {
  const { open } = useCalendar();
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const scale = Math.max(1, fontScale);
  const tracks = useMemo(() => days.map(date => {
    const { start, end, minutes, hours } = timeAxis(date, zone);
    const rows = byDay[date] ?? [];
    const slots = columns(rows, start, end, 48);
    return { date, start, minutes, hours, slots, all: rows.filter(e => e.allDay) };
  }), [days, byDay, zone]);
  const base = Math.max(100 * scale, (Math.min(width, 900) - 36) / days.length);
  const allHeight = Math.max(1, ...tracks.map(t => t.all.length)) * 48 * scale;
  return (
    <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator>
      {tracks.map(({ date, start, minutes, hours, slots, all }) => {
        const elapsed = (now.getTime() - start) / 60000;
        const gutter = 43 * scale;
        const space = slots.reduce((size, s) => Math.max(size, s.count * 54 * scale), base - gutter);
        return (
          <View key={date} style={{ width: space + gutter, borderLeftColor: colors.border, borderLeftWidth: 1 }}>
            <Pressable accessibilityRole="button" onPress={() => pick(date)}
              style={{ minHeight: 48, justifyContent: "center", paddingHorizontal: 4 }}>
              <AppText style={{ color: date === today ? colors.primary : colors.text }}>
                {dateLabel(date)}
              </AppText>
            </Pressable>
            <View style={{ height: allHeight }}>
              {all.map(event => (
                <Pressable key={occurrenceKey(event)} accessibilityRole="button" onPress={() => open({ date, event })}
                  style={{ height: 48 * scale, justifyContent: "center", paddingHorizontal: 4,
                    borderLeftWidth: 3, borderLeftColor: event.google?.color ?? colors[event.color ?? "primary"] }}>
                  <AppText variant="caption" numberOfLines={2}>종일 · {event.title}</AppText>
                </Pressable>
              ))}
            </View>
            <View style={{ height: minutes * scale }}>
              {hours.map((label, i) => (
                <View key={i} style={{ position: "absolute", top: i * 60 * scale, width: "100%",
                  borderTopWidth: 1, borderTopColor: colors.border }}>
                  <AppText variant="caption" style={{ color: colors.muted }}>{label}</AppText>
                </View>
              ))}
              {slots.map(({ event, top, bottom, column, count }) => {
                const color = event.google?.color ?? colors[event.color ?? "primary"];
                return (
                  <Pressable key={occurrenceKey(event)} accessibilityRole="button" accessibilityLabel={event.title}
                    onPress={() => open({ date, event })} style={{
                      position: "absolute", top: top * scale, height: (bottom - top) * scale,
                      left: gutter + column * space / count, width: space / count - 2,
                      borderLeftWidth: 3, borderLeftColor: color, paddingHorizontal: 3,
                      backgroundColor: color + "24", borderRadius: 4, overflow: "hidden",
                    }}>
                    <AppText variant="caption" numberOfLines={2} style={{ color: display.contrast ? colors.text : color }}>
                      {event.title}
                    </AppText>
                  </Pressable>
                );
              })}
              {today === date && elapsed >= 0 && elapsed < minutes && (
                <View pointerEvents="none" style={{ height: 2, position: "absolute", top: elapsed * scale,
                  left: gutter, right: 0, backgroundColor: colors.primary }} />
              )}
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}
