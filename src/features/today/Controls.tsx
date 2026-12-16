import { useState } from "react";
import { Image } from "expo-image";
import { Modal, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Feather from "@expo/vector-icons/Feather";
import { useRouter } from "expo-router";
import {
  AppHeader,
  AppText,
  AppIconButton,
  Row,
  type IconName,
} from "@/components";
import { useTheme } from "@/theme";
import { radius } from "@/theme/tokens";
import brand from "@/constants/brand.json";
import { useSession } from "../auth/Session";

export function Header() {
  const { colors } = useTheme();
  const {
    state: { account },
  } = useSession();
  const router = useRouter();
  const [notice, toggle] = useState(false);
  const [failed, setFailed] = useState("");
  const avatar = account?.avatar_url;
  const initial = Array.from(account?.nickname.trim() ?? "")[0];
  return (
    <View>
      <AppHeader
        title={brand.name}
        right={
          <Row style={{ gap: 4 }}>
            <AppIconButton
              icon="bell"
              label="알림"
              onPress={() => toggle((v) => !v)}
            />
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
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: colors.surface,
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
                    style={{ width: 40, height: 40 }}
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
          </Row>
        }
      />
      {notice && (
        <AppText
          accessibilityRole="alert"
          style={{ textAlign: "right", color: colors.muted }}
        >
          알림 기능을 준비하고 있어요.
        </AppText>
      )}
    </View>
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
      <View
        style={{
          paddingTop: 8,
          paddingBottom: 12,
          alignSelf: "center",
          maxWidth: 620,
          width: "100%",
          alignItems: "flex-end",
          paddingHorizontal: 24,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="빠른 추가"
          accessibilityState={{ expanded: open }}
          onPress={() => set(true)}
          style={({ pressed }) => ({
            height: 56,
            width: 56,
            borderRadius: 28,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.primary,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Feather name="plus" size={28} color={colors.onPrimary} />
        </Pressable>
      </View>
      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={close}
      >
        <View
          style={{ flex: 1, justifyContent: "flex-end", alignItems: "center" }}
        >
          <Pressable
            accessibilityLabel="메뉴 닫기"
            accessibilityRole="button"
            onPress={close}
            style={{
              position: "absolute",
              inset: 0,
              backgroundColor: brand.midnight + "A6",
            }}
          />
          <SafeAreaView
            edges={["bottom", "left", "right"]}
            accessibilityViewIsModal
            style={{
              width: "100%",
              maxWidth: 620,
              padding: 24,
              borderTopLeftRadius: radius.card,
              borderTopRightRadius: radius.card,
              backgroundColor: colors.surface,
            }}
          >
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
                  <Row style={{ minHeight: 56 }}>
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
          </SafeAreaView>
        </View>
      </Modal>
    </>
  );
}
