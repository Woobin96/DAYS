import { DayCard } from "../dday/Card";
import type { CardData } from "@/services/dday/model";
import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import Feather from "@expo/vector-icons/Feather";
import { AppText, Row } from "@/components";
import { useTheme } from "@/theme";
import { radius } from "@/theme/tokens";
export function FeaturedCard({ item }: { item: CardData | null }) {
  const { colors } = useTheme();
  const router = useRouter();
  if (item) return <DayCard card={item} layout="list" />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="D-Day 탭으로 이동"
      onPress={() => router.navigate("/dday")}
      style={({ pressed }) => ({
        backgroundColor: colors.surface,
        borderRadius: radius.card,
        overflow: "hidden",
        opacity: pressed ? 0.85 : 1,
      })}
    >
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
    </Pressable>
  );
}
