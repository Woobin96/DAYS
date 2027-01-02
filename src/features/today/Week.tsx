import { usePage } from "@/components/Layout";
import { useMemo } from "react";
import { PanResponder, Pressable, View, Platform } from "react-native";
import Feather from "@expo/vector-icons/Feather";
import { AppText, Row, AppIconButton } from "@/components";
import { brandColors } from "@/theme/tokens";
import { useTheme } from "@/theme";
import { Selection } from "@/components/Motion";
import { dateLabel, shiftDay, weekdayOf, weekdays } from "@/utils/dates";
import type { WeekData } from "@/services/dashboard";

type Props = {
  week: string[];
  today: string;
  selected: string;
  data?: WeekData;
  pick: (date: string | null) => void;
  calendar: () => void;
};
export function Week({ week, today, selected, data, pick, calendar }: Props) {
  const { colors } = useTheme();
  const { gutter, wide } = usePage();
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) =>
          Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) > 36) pick(shiftDay(selected, g.dx < 0 ? 7 : -7));
        },
      }),
    [selected, pick],
  );
  const [year, month] = selected.split("-");
  return (
    <View style={{ gap: 4 }}>
      <Row style={{ gap: 0 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="선택한 날짜를 Calendar에서 열기"
          onPress={calendar}
          style={{ flex: 1, minHeight: 48, justifyContent: "center" }}
        >
          <Row style={{ gap: 8 }}>
            <AppText variant="h3" style={{ flexShrink: 1 }}>
              {selected === today
                ? "이번 주"
                : year + "년 " + Number(month) + "월"}
            </AppText>
            <Feather name="chevron-down" size={16} color={colors.muted} />
          </Row>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => pick(null)}
          style={{
            minWidth: 48,
            minHeight: 48,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <AppText variant="label" style={{ color: colors.primary }}>
            오늘
          </AppText>
        </Pressable>
        <AppIconButton
          icon="chevron-left"
          label="이전 주"
          onPress={() => pick(shiftDay(selected, -7))}
        />
        <AppIconButton
          icon="chevron-right"
          label="다음 주"
          onPress={() => pick(shiftDay(selected, 7))}
        />
      </Row>
      <View
        {...swipe.panHandlers}
        style={{
          flexDirection: "row",
          marginHorizontal: wide ? -12 : -gutter,
          ...Platform.select({ web: { touchAction: "pan-y" as const } }),
        }}
      >
        {week.map((date) => {
          const index = weekdayOf(date);
          const chosen = date === selected;
          const current = date === today;
          const event = !!data?.byDate[date]?.length;
          const special = data?.specialDates.includes(date);
          const weekdayInk =
            index === 0
              ? colors.error
              : index === 6
                ? colors.blue
                : colors.muted;
          const ink = chosen
            ? current
              ? brandColors.midnight
              : colors.background
            : current
              ? colors.primary
              : index === 0 || index === 6
                ? weekdayInk
                : colors.text;
          return (
            <Pressable
              key={date}
              accessibilityRole="button"
              accessibilityState={{ selected: chosen }}
              accessibilityLabel={[
                dateLabel(date, true),
                current && "오늘",
                event && "일정 있음",
                special && "기념일 있음",
              ]
                .filter(Boolean)
                .join(", ")}
              onPress={() => pick(current ? null : date)}
              style={{ flex: 1, alignItems: "center", minHeight: 56 }}
            >
              <AppText
                maxFontSizeMultiplier={1.4}
                variant="caption"
                style={{ color: current ? colors.primary : weekdayInk }}
              >
                {weekdays[index]}
              </AppText>
              <Selection
                active={chosen}
                style={{
                  marginVertical: 3,
                  minWidth: 34,
                  minHeight: 34,
                  justifyContent: "center",
                  alignItems: "center",
                  borderRadius: 24,
                  backgroundColor: chosen
                    ? current
                      ? colors.accent
                      : colors.text
                    : current
                      ? colors.selected
                      : "transparent",
                }}
              >
                <AppText
                  maxFontSizeMultiplier={1.3}
                  variant="large"
                  style={{ color: ink }}
                >
                  {Number(date.slice(-2))}
                </AppText>
              </Selection>
              <Row style={{ gap: 4, height: 6 }}>
                {event && (
                  <View
                    style={{
                      width: 5,
                      height: 5,
                      borderRadius: 3,
                      backgroundColor: colors.blue,
                    }}
                  />
                )}
                {special && (
                  <View
                    style={{
                      width: 6,
                      height: 6,
                      transform: [{ rotate: "45deg" }],
                      backgroundColor: colors.accent,
                    }}
                  />
                )}
              </Row>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
