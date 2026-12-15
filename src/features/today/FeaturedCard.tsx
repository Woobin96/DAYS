import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import Feather from "@expo/vector-icons/Feather";
import { AppText, Row } from "@/components";
import { useTheme } from "@/theme";
import { radius } from "@/theme/tokens";
import { dateLabel } from "@/utils/dates";
import type { DDay } from "@/types/domain";
export function FeaturedCard({ item }: { item: DDay | null }) {
  const { colors } = useTheme();
  const router = useRouter();
  const ink = colors.onPrimary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="D-Day 탭으로 이동"
      onPress={() => router.navigate("/dday")}
      style={({ pressed }) => ({
        backgroundColor: item
          ? colors[item.color ?? "primary"]
          : colors.surface,
        borderRadius: radius.card,
        overflow: "hidden",
        opacity: pressed ? 0.85 : 1,
      })}
    >
      {item ? (
        <View style={{ padding: 24, gap: 4 }}>
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              right: 0,
              bottom: 0,
              width: "100%",
              height: 124,
            }}
          >
            <View
              style={{
                position: "absolute",
                width: 48,
                height: 48,
                right: 98,
                bottom: 43,
                borderRadius: 24,
                backgroundColor: ink,
                opacity: 0.08,
              }}
            />
            {[0, 1, 2].map((i) => (
              <View
                key={i}
                style={{
                  position: "absolute",
                  backgroundColor: ink,
                  borderRadius: 110,
                  width: 220,
                  height: 156,
                  bottom: -89 - i * 17,
                  right: i === 1 ? -12 : -110 + i * 18,
                  opacity: 0.11,
                  transform: [{ rotate: i === 1 ? "20deg" : "-26deg" }],
                }}
              />
            ))}
          </View>
          <Row style={{ gap: 8 }}>
            <Feather name="heart" size={15} color={ink} />
            <AppText style={{ flex: 1, color: ink }}>
              {item.category ?? "디데이"}
            </AppText>
            <Feather name="arrow-up-right" size={19} color={ink} />
          </Row>
          <Row style={{ flexWrap: "wrap", justifyContent: "space-between" }}>
            <AppText variant="h2" style={{ color: ink, flexShrink: 1 }}>
              {item.title}
            </AppText>
            {!!item.displayValue && (
              <AppText
                variant="display"
                style={{ color: ink, letterSpacing: -1 }}
              >
                {item.displayValue}
              </AppText>
            )}
          </Row>
          <AppText style={{ color: ink }}>
            {dateLabel(item.localDate, true)}
          </AppText>
        </View>
      ) : (
        <Row style={{ padding: 24 }}>
          <Feather name="heart" size={24} color={colors.primary} />
          <View style={{ flex: 1, gap: 4 }}>
            <AppText variant="h3">대표 디데이</AppText>
            <AppText style={{ color: colors.muted }}>
              기억하고 싶은 순간을 등록해 보세요.
            </AppText>
          </View>
          <Feather name="chevron-right" size={18} color={colors.muted} />
        </Row>
      )}
    </Pressable>
  );
}
