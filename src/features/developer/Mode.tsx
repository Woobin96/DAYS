import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState, Platform, Pressable } from "react-native";
import { useFocusEffect } from "expo-router";
import {
  AppButton,
  AppIconButton,
  AppScreen,
  AppText,
  Row,
} from "@/components";
import { BrandMark } from "@/components/BrandMark";
import { useDaysToast } from "@/components/DaysToast";
import { AppModal } from "@/components/Motion";
import { useSession } from "../auth/Session";
import { Group, Item, Hint } from "../account/Parts";
import { DeveloperPushTools } from "../notifications/Host";
import { version, build } from "./build";
import { logoSequence } from "./taps";
import { Diagnostics } from "../ads/Diagnostics";
import { useAds } from "../ads/Provider";

const flag = "developerMode";
const Mode = createContext<{
  enabled: boolean;
  open: () => void;
  activate: () => void;
} | null>(null);
export const useDeveloper = () => useContext(Mode)!;

export function DeveloperProvider({ children }: PropsWithChildren) {
  // Session drafts survive an account revalidation but are discarded on sign-out.
  const { drafts } = useSession();
  const { simulate } = useAds();
  const [enabled, enable] = useState(() => drafts.get(flag) === true);
  const [visible, show] = useState(false);
  const toast = useDaysToast();
  function activate() {
    if (drafts.has(flag)) return;
    drafts.set(flag, true);
    enable(true);
    show(true);
    toast.success("개발자 모드가 활성화되었습니다.");
  }
  function exit() {
    if (!drafts.delete(flag)) return;
    simulate(false);
    enable(false);
    show(false);
    toast.success("개발자 모드가 종료되었습니다.");
  }
  const close = () => show(false);
  return (
    <Mode.Provider
      value={{ enabled, activate, open: () => enabled && show(true) }}
    >
      {children}
      {enabled && visible && (
        <AppModal onRequestClose={close}>
          <AppScreen full>
            <Row>
              <AppIconButton
                icon="arrow-left"
                label="돌아가기"
                onPress={close}
              />
              <AppText variant="h2" accessibilityRole="header">
                Developer Mode
              </AppText>
            </Row>
            <Group title="푸시 알림">
              <DeveloperPushTools />
            </Group>
            <Diagnostics />
            <Group title="앱 환경">
              <Item
                icon="smartphone"
                label="플랫폼"
                value={Platform.select({
                  ios: "iOS",
                  android: "Android",
                  default: "Web",
                })}
              />
              <Item icon="package" label="앱 버전" value={version} />
              <Item icon="layers" label="빌드 번호" value={build} />
              <Item
                icon="code"
                label="실행 환경"
                value={__DEV__ ? "개발" : "배포"}
              />
            </Group>
            <Hint>
              이 모드는 앱을 다시 시작하거나 로그아웃하면 종료됩니다. 활성화
              중에는 MY에서 다시 열 수 있습니다.
            </Hint>
            <AppButton label="개발자 모드 종료" onPress={exit} />
          </AppScreen>
        </AppModal>
      )}
    </Mode.Provider>
  );
}

export function HomeLogo({ size, light }: { size: number; light: boolean }) {
  const { enabled, activate } = useDeveloper();
  const toast = useDaysToast();
  const [sequence] = useState(logoSequence);
  const held = useRef(false);
  const hint = useRef<number | undefined>(undefined);
  const expiry = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const reset = useCallback(() => {
    clearTimeout(expiry.current);
    sequence.reset();
    held.current = true;
    toast.dismiss(hint.current);
    hint.current = undefined;
  }, [sequence, toast]);
  useFocusEffect(
    useCallback(() => {
      const sub = AppState.addEventListener("change", (state) => {
        if (state !== "active") reset();
      });
      return () => {
        sub.remove();
        reset();
      };
    }, [reset]),
  );
  function press() {
    if (held.current || enabled) return;
    held.current = true;
    const count = sequence.tap(performance.now());
    if (count === 10) {
      reset();
      activate();
    } else if (count >= 7) {
      clearTimeout(expiry.current);
      expiry.current = setTimeout(() => toast.dismiss(hint.current), 1501);
      hint.current = toast.info(
        "개발자 모드까지 " + (10 - count) + "회 남았습니다.",
      );
    } else toast.dismiss(hint.current);
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="DAYS"
      onPressIn={() => {
        held.current = false;
      }}
      onLongPress={() => {
        held.current = true;
      }}
      onPress={press}
      style={{
        width: 48,
        height: 48,
        marginHorizontal: (size - 48) / 2,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <BrandMark size={size} light={light} />
    </Pressable>
  );
}
