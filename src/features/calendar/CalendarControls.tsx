import { Pressable, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIconButton, AppText, Row } from "@/components";
import { Selection } from "@/components/Motion";
import { usePage } from "@/components/Layout";
import { modes, type Mode } from "@/services/calendar/dates";
import { useTheme } from "@/theme";
import { dateLabel } from "@/utils/dates";

const views = Object.keys(modes) as Mode[];

export function CalendarControls({
  mode, choose, move, today, selected,
}: {
  mode: Mode;
  choose: (mode: Mode) => void;
  move: (step: number) => void;
  today: () => void;
  selected: string;
}) {
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const { left, right } = useSafeAreaInsets();
  const { gutter } = usePage();
  // Four views and three navigation targets need at least 7 × 48dp plus the gap.
  const stacked = width - left - right - gutter * 2 < 348 || fontScale > 1.2;
  const navigation = (
    <Row style={{ gap: 0 }}>
      <AppIconButton icon="chevron-left" label="이전 기간" onPress={() => move(-1)} />
      <Pressable
        accessibilityRole="button"
        onPress={today}
        style={{ minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" }}
      >
        <AppText variant="label" maxFontSizeMultiplier={1.5} style={{
          color: colors.primary, backgroundColor: colors.selected,
          paddingHorizontal: 10, paddingVertical: 5, borderRadius: 18, overflow: "hidden",
        }}>
          오늘
        </AppText>
      </Pressable>
      <AppIconButton icon="chevron-right" label="다음 기간" onPress={() => move(1)} />
    </Row>
  );
  const segments = (
    <Row accessibilityRole="tablist" style={{
      gap: 0, minHeight: 48, maxWidth: stacked ? undefined : 320,
      flex: stacked ? undefined : 1,
    }}>
      <View pointerEvents="none" style={{
        position: "absolute", left: 0, right: 0, top: 5, bottom: 5,
        borderRadius: 13, backgroundColor: colors.secondary,
      }} />
      {views.map(value => {
        const active = mode === value;
        return (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            aria-selected={active}
            onPress={() => choose(value)}
            style={{ flex: 1, minWidth: 48, minHeight: 48, paddingVertical: 8, justifyContent: "center" }}
          >
            <Selection active={active} style={{
              marginHorizontal: 3, paddingVertical: 6, minHeight: 32,
              alignItems: "center", justifyContent: "center", borderRadius: 10,
              backgroundColor: active ? colors.elevated : "transparent",
            }}>
              <AppText variant={active ? "label" : "large"} maxFontSizeMultiplier={1.5}
                style={{ color: active ? colors.text : colors.muted, fontSize: 13, lineHeight: 19 }}>
                {modes[value]}
              </AppText>
            </Selection>
          </Pressable>
        );
      })}
    </Row>
  );
  return stacked ? (
    <>
      <Row style={{ gap: 0, justifyContent: "space-between" }}>
        <AppText variant="caption" numberOfLines={1} style={{ flex: 1, color: colors.muted }}>
          {dateLabel(selected)}
        </AppText>
        {navigation}
      </Row>
      {segments}
    </>
  ) : (
    <Row style={{ gap: 8, justifyContent: "space-between" }}>
      {segments}
      {navigation}
    </Row>
  );
}
