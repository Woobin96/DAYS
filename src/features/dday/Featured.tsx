import { View } from "react-native";

import { AppText, AppButton } from "@/components";
import { useTheme } from "@/theme";

import { useDays } from "./Store";

export function FirstDay() {
  const { colors } = useTheme();
  const { create } = useDays();
  return (
    <View
      style={{
        paddingVertical: 40,
        paddingHorizontal: 20,
        gap: 12,
        alignItems: "center",
      }}
    >
      <AppText variant="display" style={{ color: colors.primary }}>
        D−
      </AppText>
      <AppText variant="h2" style={{ textAlign: "center" }}>
        기억하고 싶은 순간이 있나요?
      </AppText>
      <AppText style={{ textAlign: "center", color: colors.muted }}>
        첫 번째 디데이를 등록해 보세요.
      </AppText>
      <View style={{ marginTop: 12, minWidth: 180 }}>
        <AppButton tone="accent" label="디데이 추가" onPress={create} />
      </View>
    </View>
  );
}
