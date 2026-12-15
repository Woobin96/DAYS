import { View } from "react-native";
import Constants from "expo-constants";
import {
  AppScreen,
  AppHeader,
  AppCard,
  AppText,
  AppChip,
  Row,
  SectionHeader,
  AppDivider,
} from "@/components";
import { useTheme } from "@/theme";
import { modes } from "@/storage/preferences";
import Feather from "@expo/vector-icons/Feather";
const labels = { system: "시스템", light: "라이트", dark: "다크" };
export default function Account() {
  const { colors, mode, setMode } = useTheme();
  return (
    <AppScreen>
      <AppHeader title="MY" />
      <Row>
        <Feather name="user" size={32} color={colors.primary} />
        <AppText variant="large" style={{ flex: 1 }}>
          Preview Mode · 로그인 전
        </AppText>
      </Row>
      <AppCard>
        <SectionHeader>테마 설정</SectionHeader>
        <Row
          accessibilityRole="radiogroup"
          style={{ flexWrap: "wrap", gap: 8 }}
        >
          {modes.map((value) => (
            <AppChip
              key={value}
              label={labels[value]}
              selected={mode === value}
              onPress={() => setMode(value)}
            />
          ))}
        </Row>
      </AppCard>
      {[
        ["계정 정보", "Google Calendar 연결", "알림 설정"],
        ["앱 버전", "서비스 이용약관", "개인정보 처리방침", "로그아웃"],
      ].map((group) => (
        <AppCard key={group[0]}>
          {group.map((item, i) => (
            <View key={item}>
              {i > 0 && <AppDivider />}
              <Row style={{ minHeight: 48 }}>
                <AppText style={{ flex: 1 }}>{item}</AppText>
                <AppText style={{ color: colors.muted }}>
                  {item === "앱 버전"
                    ? (Constants.expoConfig?.version ?? "확인 불가")
                    : "준비 중"}
                </AppText>
              </Row>
            </View>
          ))}
        </AppCard>
      ))}
    </AppScreen>
  );
}
