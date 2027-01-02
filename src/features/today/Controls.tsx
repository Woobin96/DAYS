import { usePage } from "@/components/Layout";
import { NoticeBell } from "../notifications/Host";
import { AddAction } from "@/components/AddAction";
import type { ReactNode } from "react";
import { useState } from "react";
import { Image } from "expo-image";
import { Pressable, View } from "react-native";
import { HomeLogo } from "../developer/Mode";
import { BottomSheet } from "@/components";
import Feather from "@expo/vector-icons/Feather";
import { useRouter } from "expo-router";
import { AppText, AppIconButton, Row, type IconName } from "@/components";
import { useTheme } from "@/theme";
import { light } from "@/theme/tokens";
import brand from "@/constants/brand.json";
import { useSession } from "../auth/Session";

export function Header({ action }: { action: ReactNode }) {
  const { colors } = useTheme();
  const { narrow } = usePage();
  const {
    state: { account },
  } = useSession();
  const router = useRouter();

  const [failed, setFailed] = useState("");
  const avatar = account?.avatar_url;
  const initial = Array.from(account?.nickname.trim() ?? "")[0];
  return (
    <Row style={{ gap: 8 }}>
      <HomeLogo size={narrow ? 24 : 30} light={colors === light} />
      <AppText
        accessibilityRole="header"
        variant="h2"
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1.3}
        style={{ flex: 1, letterSpacing: -0.7 }}
      >
        {brand.name}
      </AppText>
      <Row style={{ gap: 0 }}>
        <NoticeBell />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="내 프로필, MY 열기"
          onPress={() => router.navigate("/my")}
          style={{
            width: 48,
            height: 48,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: colors.secondary,
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
            }}
          >
            {avatar &&
            /^(https:\/\/|data:image\/jpeg;base64,)/.test(avatar) &&
            failed !== avatar ? (
              <Image
                source={avatar}
                cachePolicy="none"
                style={{ width: 34, height: 34 }}
                onError={() => setFailed(avatar)}
              />
            ) : initial ? (
              <AppText
                variant="h3"
                maxFontSizeMultiplier={1.5}
                style={{ color: colors.primary }}
              >
                {initial}
              </AppText>
            ) : (
              <Feather name="user" size={20} color={colors.muted} />
            )}
          </View>
        </Pressable>
        {action}
      </Row>
    </Row>
  );
}
type CreateTarget = "event/new" | "dday/new" | "task/new";
const actions: [CreateTarget, string, IconName][] = [
  ["event/new", "일정 추가", "calendar"],
  ["dday/new", "디데이 추가", "heart"],
  ["task/new", "할 일 추가", "check-square"],
];
export function QuickAdd({
  routes = {},
}: {
  routes?: Partial<Record<CreateTarget, () => void>>;
}) {
  const { colors } = useTheme();
  const [open, set] = useState(false);
  const close = () => set(false);
  return (
    <>
      <AddAction label="빠른 추가" onPress={() => set(true)} expanded={open} />
      <BottomSheet visible={open} onClose={close}>
        <Row>
          <AppText variant="h2" style={{ flex: 1 }}>
            빠른 추가
          </AppText>
          <AppIconButton icon="x" label="닫기" onPress={close} />
        </Row>
        {actions.map(([target, label, icon]) => {
          const openRoute = routes[target];
          return (
            <Pressable
              key={target}
              accessibilityRole="button"
              disabled={!openRoute}
              accessibilityState={{ disabled: !openRoute }}
              onPress={() => {
                close();
                openRoute?.();
              }}
            >
              <Row
                style={{
                  minHeight: 56,
                  borderTopWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Feather name={icon} color={colors.muted} size={20} />
                <AppText variant="large" style={{ flex: 1 }}>
                  {label}
                </AppText>
                {!openRoute && (
                  <AppText style={{ color: colors.muted }}>준비 중</AppText>
                )}
              </Row>
            </Pressable>
          );
        })}
      </BottomSheet>
    </>
  );
}
