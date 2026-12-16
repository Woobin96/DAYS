import { View } from "react-native";
import Feather from "@expo/vector-icons/Feather";
import { AppText, AppButton } from "@/components";
import { useTheme } from "@/theme";
import { swatches, inkColors } from "@/theme/tokens";
import { useDays } from "./Store";

export function FirstDay() {
  const { colors } = useTheme();
  const { create } = useDays();
  return (
    <View
      style={{
        paddingVertical: 44,
        paddingHorizontal: 20,
        gap: 12,
        alignItems: "center",
        borderRadius: 24,
        backgroundColor: colors.surface,
      }}
    >
      <View
        accessible={false}
        style={{
          height: 148,
          width: 182,
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 8,
        }}
      >
        <View
          style={{
            backgroundColor: swatches[2],
            height: 96,
            width: 106,
            borderRadius: 18,
            position: "absolute",
            left: 19,
            top: 32,
            transform: [{ rotate: "-16deg" }],
          }}
        />
        <View
          style={{
            backgroundColor: swatches[0],
            width: 112,
            height: 104,
            borderRadius: 18,
            transform: [{ rotate: "9deg" }],
            left: 10,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {[24, 76].map((left) => (
            <View
              key={left}
              style={{
                position: "absolute",
                top: -8,
                left,
                width: 10,
                height: 25,
                borderRadius: 6,
                backgroundColor: inkColors.dark,
              }}
            />
          ))}
          <View style={{ marginTop: 12 }}>
            <Feather name="heart" color={inkColors.dark} size={46} />
          </View>
        </View>
        <View style={{ position: "absolute", right: -6, top: 0 }}>
          <Feather name="plus" color={colors.primary} size={24} />
        </View>
        <View style={{ position: "absolute", left: 0, bottom: 0 }}>
          <Feather name="star" color={colors.warning} size={19} />
        </View>
      </View>
      <AppText variant="h2" style={{ textAlign: "center" }}>
        기억하고 싶은 순간이 있나요?
      </AppText>
      <AppText style={{ textAlign: "center", color: colors.muted }}>
        첫 번째 디데이를 등록해 보세요.
      </AppText>
      <View style={{ marginTop: 12, minWidth: 180 }}>
        <AppButton label="+ 디데이 추가" onPress={create} />
      </View>
    </View>
  );
}
