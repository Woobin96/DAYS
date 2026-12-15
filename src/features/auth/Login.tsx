import { Image, View } from "react-native";
import { usePreview } from "./preview";
import brand from "@/constants/brand.json";
import { AppButton, AppScreen, AppText } from "@/components";
import { useTheme } from "@/theme";
export default function Login() {
  const enter = usePreview();
  const { colors } = useTheme();
  return (
    <AppScreen full>
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          gap: 12,
        }}
      >
        <Image
          source={require("../../../assets/icon.png")}
          style={{ width: 96, height: 96, borderRadius: 24 }}
        />
        <AppText variant="display" style={{ letterSpacing: 2 }}>
          {brand.name}
        </AppText>
        <AppText variant="large" style={{ color: colors.muted }}>
          {brand.slogan}
        </AppText>
      </View>
      <AppText style={{ textAlign: "center", color: colors.muted }}>
        {__DEV__
          ? "개발용 미리보기 · 로그인 없이 화면을 둘러보세요."
          : "로그인 기능을 준비하고 있어요."}
      </AppText>
      {__DEV__ && <AppButton label="Preview Mode 시작" onPress={enter} />}
    </AppScreen>
  );
}
