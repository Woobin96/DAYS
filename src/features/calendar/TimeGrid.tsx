import { Pressable, View } from "react-native";
import { AppText, Row } from "@/components";
import { useTheme } from "@/theme";
import { weekdayOf, weekdays, localClock, dateLabel } from "@/utils/dates";
import { blocks, minutes } from "@/services/calendar/blocks";
import { fields, weekdayColor } from "@/services/calendar/dates";
import { useCalendar } from "./Store";
import type { GridProps } from "./Month";
const hours = Array.from({ length: 24 }, (_, i) => i);
const scale = 1.1;
export function TimeGrid({
  days,
  byDay,
  selected,
  today,
  pick,
  now,
}: GridProps & { now: Date }) {
  const { zone, open } = useCalendar();
  const { colors } = useTheme();
  const daily = days.length === 1;
  return (
    <View>
      <Row style={{ gap: 0, paddingLeft: 44 }}>
        {days.map((day) => (
          <Pressable
            key={day}
            accessibilityRole="button"
            accessibilityLabel={dateLabel(day)}
            onPress={() => pick(day)}
            style={{
              flex: 1,
              minHeight: 52,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor:
                selected === day ? colors.primary : colors.background,
              borderRadius: 12,
            }}
          >
            <AppText
              maxFontSizeMultiplier={1.4}
              style={{
                color:
                  selected === day
                    ? colors.onPrimary
                    : colors[weekdayColor(day)],
              }}
            >
              {daily
                ? dateLabel(day, true)
                : weekdays[weekdayOf(day)] + "\n" + Number(day.slice(-2))}
            </AppText>
          </Pressable>
        ))}
      </Row>
      <Row style={{ gap: 0, alignItems: "stretch", marginVertical: 8 }}>
        <AppText variant="caption" style={{ width: 44, color: colors.muted }}>
          종일
        </AppText>
        {days.map((day) => (
          <View key={day} style={{ flex: 1, minWidth: 0, gap: 4 }}>
            {byDay[day]
              .filter((e) => e.allDay)
              .map((event) => (
                <Pressable
                  accessibilityRole="button"
                  key={event.id}
                  onPress={() => open({ date: day, event })}
                  style={{
                    padding: 4,
                    backgroundColor: colors[event.color ?? "primary"] + "25",
                    borderRadius: 6,
                  }}
                >
                  <AppText variant="caption" numberOfLines={2}>
                    {event.title}
                  </AppText>
                </Pressable>
              ))}
          </View>
        ))}
      </Row>
      <Row style={{ gap: 0, alignItems: "flex-start" }}>
        <View style={{ width: 44 }}>
          {[...hours, 24].map((h) => (
            <AppText
              key={h}
              variant="caption"
              maxFontSizeMultiplier={1.1}
              style={{
                height: h === 24 ? 20 : 60 * scale,
                color: colors.muted,
              }}
            >
              {String(h).padStart(2, "0")}:00
            </AppText>
          ))}
        </View>
        {days.map((day) => (
          <View key={day} style={{ flex: 1, minWidth: 0 }}>
            {hours.map((hour) => (
              <Pressable
                key={hour}
                accessibilityRole="button"
                accessibilityLabel={
                  dateLabel(day) + " " + hour + "시 일정 추가"
                }
                onPress={() => open({ date: day, hour })}
                style={({ pressed }) => ({
                  height: 60 * scale,
                  borderTopWidth: 1,
                  borderLeftWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: pressed ? colors.surface : colors.background,
                })}
              />
            ))}
            {blocks(byDay[day], day, zone).map(
              ({ event, top, height, lane, columns }) => {
                const color = colors[event.color ?? "primary"];
                const { from, to } = fields(event, zone);
                const label = from + " – " + to + " " + event.title;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    key={event.id}
                    onPress={() => open({ date: day, event })}
                    style={{
                      position: "absolute",
                      top: top * scale,
                      height: height * scale,
                      width: `${100 / columns}%`,
                      left: `${(lane * 100) / columns}%`,
                      backgroundColor: colors.surface,
                      borderRadius: 5,
                      borderLeftWidth: 3,
                      borderColor: color,
                      overflow: "hidden",
                    }}
                  >
                    <View
                      style={{
                        flex: 1,
                        backgroundColor: color + "20",
                        padding: daily ? 6 : 2,
                      }}
                    >
                      <AppText variant="caption" style={{ color }}>
                        {daily ? label : event.title}
                      </AppText>
                      {daily && !!event.location && (
                        <AppText variant="caption">{event.location}</AppText>
                      )}
                    </View>
                  </Pressable>
                );
              },
            )}
            {day === today && (
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  top: minutes(localClock(now, zone).time) * scale,
                  height: 2,
                  left: 0,
                  right: 0,
                  backgroundColor: colors.error,
                }}
              />
            )}
          </View>
        ))}
      </Row>
    </View>
  );
}
