import { View } from "react-native";
import Feather from "@expo/vector-icons/Feather";
import { AppCard, AppText, Row } from "@/components";
import { useTheme } from "@/theme";
export function Featured() {
  const { colors } = useTheme();
  return (
    <AppCard style={{ backgroundColor: colors.primary, padding: 24 }}>
      <Row>
        <View style={{ flex: 1, gap: 8 }}>
          <AppText variant="h3" style={{ color: colors.onPrimary }}>
            대표 디데이
          </AppText>
          <AppText style={{ color: colors.onPrimary }}>
            아직 지정한 날이 없어요.
          </AppText>
        </View>
        <View style={{ transform: [{ rotate: "12deg" }] }}>
          <Feather name="heart" size={52} color={colors.onPrimary} />
        </View>
      </Row>
    </AppCard>
  );
}
