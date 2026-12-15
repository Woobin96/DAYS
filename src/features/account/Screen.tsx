import { View, Modal } from "react-native";
import { useState } from "react";
import { useSession } from "../auth/Session";
import { TextAction, useRequest } from "../auth/Form";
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
  AppButton,
  ErrorState,
} from "@/components";
import { useTheme } from "@/theme";
import { modes } from "@/storage/preferences";
import Feather from "@expo/vector-icons/Feather";
const labels = { system: "시스템", light: "라이트", dark: "다크" };
export default function Account() {
  const { colors, mode, setMode } = useTheme();
  const {
    state: { account },
    logout,
    preview,
  } = useSession();
  const [confirm, show] = useState(false);
  const { busy, error, run } = useRequest();
  const action = preview ? "미리보기 종료" : "로그아웃";
  return (
    <AppScreen>
      <AppHeader title="MY" />
      <Row>
        <Feather name="user" size={32} color={colors.primary} />
        <View style={{ flex: 1, gap: 4 }}>
          <AppText variant="large">
            {account?.nickname ?? "Preview Mode · 로그인 전"}
          </AppText>
          {account && (
            <AppText style={{ color: colors.muted }}>{account.email}</AppText>
          )}
        </View>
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
        ["로그인 방식", "Google Calendar 연결", "알림 설정"],
        ["앱 버전", "서비스 이용약관", "개인정보 처리방침"],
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
                    : item === "로그인 방식"
                      ? (account?.provider ?? "로그인 전")
                      : item === "Google Calendar 연결"
                        ? "미연결"
                        : "준비 중"}
                </AppText>
              </Row>
            </View>
          ))}
        </AppCard>
      ))}
      <TextAction label={action} onPress={() => show(true)} />
      <Modal
        transparent
        visible={confirm}
        onRequestClose={() => {
          if (!busy) show(false);
        }}
      >
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            backgroundColor: colors.background + "CC",
            padding: 24,
          }}
        >
          <AppCard
            accessibilityViewIsModal
            style={{ width: "100%", maxWidth: 380, padding: 24 }}
          >
            <SectionHeader>
              {preview
                ? "미리보기를 종료할까요?"
                : "이 기기에서 로그아웃할까요?"}
            </SectionHeader>
            {!!error && <ErrorState message={error} />}
            <AppButton
              label={busy ? "처리 중…" : action}
              onPress={busy ? undefined : () => void run(logout)}
            />
            <TextAction
              label="취소"
              muted
              onPress={busy ? undefined : () => show(false)}
            />
          </AppCard>
        </View>
      </Modal>
    </AppScreen>
  );
}
