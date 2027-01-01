import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useState,
  type PropsWithChildren,
} from "react";
import {
  AccessibilityInfo,
  Platform,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Feather from "@expo/vector-icons/Feather";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTabLayout } from "@/navigation/TabLayout";
import { useTheme } from "@/theme";
import { dark, brandColors } from "@/theme/tokens";
import { createToast, enterMs, exitMs, type Notice } from "./toastState";

const Actions = createContext<ReturnType<typeof createToast>["api"] | null>(
  null,
);
const Display = createContext<{
  notice?: Notice;
  top?: string;
  register: (id: string) => () => void;
} | null>(null);

export function useDaysToast() {
  const api = useContext(Actions);
  if (!api) throw Error("DaysToastProvider missing");
  return api;
}

export function DaysToastProvider({ children }: PropsWithChildren) {
  const [notice, publish] = useState<Notice>();
  const [controller] = useState(() => createToast(publish));
  useLayoutEffect(controller.mount, [controller]);
  const [windows, setWindows] = useState<string[]>([]);
  const register = useCallback((id: string) => {
    setWindows((stack) => [...stack, id]);
    return () => setWindows((stack) => stack.filter((key) => key !== id));
  }, []);
  useEffect(() => {
    if (notice && !notice.leaving && Platform.OS === "ios")
      AccessibilityInfo.announceForAccessibility(notice.message);
  }, [notice]);
  return (
    <Actions.Provider value={controller.api}>
      <Display.Provider
        value={{ notice, top: windows[windows.length - 1], register }}
      >
        {children}
      </Display.Provider>
    </Actions.Provider>
  );
}

// Native modals have separate windows. Only the foremost window paints the notice.
export function DaysToastHost({ modal = false }: { modal?: boolean }) {
  const display = useContext(Display);
  const register = display?.register;
  const id = useId();
  useLayoutEffect(
    () => (modal && register ? register(id) : undefined),
    [modal, register, id],
  );
  if (!display?.notice || display.top !== (modal ? id : undefined)) return null;
  return (
    <DaysToast key={display.notice.id} notice={display.notice} modal={modal} />
  );
}

const icons = {
  success: ["check-circle", dark.success],
  error: ["alert-circle", dark.error],
  warning: ["alert-triangle", dark.warning],
  info: ["info", dark.blue],
} as const;

function DaysToast({ notice, modal }: { notice: Notice; modal: boolean }) {
  const safe = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const tabs = useTabLayout();
  const { colors, fonts } = useTheme();
  const [icon, tint] = icons[notice.kind];
  const reduced = useReducedMotion();
  const alpha = useSharedValue(notice.leaving ? 1 : 0);
  const y = useSharedValue(reduced || notice.leaving ? 0 : 8);
  useEffect(() => {
    alpha.value = withTiming(notice.leaving ? 0 : 1, {
      duration: notice.leaving ? exitMs : enterMs,
    });
    y.value = withTiming(0, { duration: enterMs });
    return () => {
      cancelAnimation(alpha);
      cancelAnimation(y);
    };
  }, [alpha, y, notice.leaving]);
  const animation = useAnimatedStyle(() => ({
    opacity: alpha.value,
    transform: [{ translateY: y.value }],
  }));
  // Leave room for sheet actions. With an IME, anchor above the editor.
  const position = tabs?.hidden
    ? { top: safe.top + 12 }
    : { bottom: (modal ? safe.bottom + 64 : tabs?.inset || safe.bottom) + 12 };
  const margin = 20 + Math.max(safe.left, safe.right);
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: margin,
        right: margin,
        ...position,
        alignItems: "center",
        zIndex: 1000,
      }}
    >
      <Animated.View
        accessible
        accessibilityLabel={notice.message}
        accessibilityLiveRegion={
          notice.kind === "error" ? "assertive" : "polite"
        }
        accessibilityRole={notice.kind === "error" ? "alert" : undefined}
        style={[
          {
            minHeight: 44,
            maxWidth: Math.min(480, width - 2 * margin),
            flexShrink: 1,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 9,
            paddingHorizontal: 16,
            paddingVertical: 10,
            borderRadius: 24,
            backgroundColor: colors === dark ? colors.elevated : "#24262C",
            borderWidth: colors === dark ? 1 : 0,
            borderColor: colors.border,
          },
          animation,
        ]}
      >
        <Feather
          name={icon}
          size={19}
          color={tint}
          allowFontScaling={false}
          accessible={false}
        />
        <Text
          numberOfLines={2}
          style={{
            flexShrink: 1,
            textAlign: "center",
            fontSize: 14,
            lineHeight: 21,
            fontFamily: fonts ? "Medium" : undefined,
            fontWeight: fonts ? undefined : "500",
            color: colors === dark ? colors.text : brandColors.ivory,
          }}
        >
          {notice.message}
        </Text>
      </Animated.View>
    </View>
  );
}
