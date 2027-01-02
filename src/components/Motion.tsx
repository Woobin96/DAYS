import { DaysToastHost } from "./DaysToast";
import {
  useEffect,
  useLayoutEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Modal, type ModalProps, type ViewProps } from "react-native";
import Animated, {
  FadeInDown,
  FadeOut,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  withSequence,
  useReducedMotion,
} from "react-native-reanimated";
import { motion } from "@/theme/tokens";

// A native modal does not blur its parent route. Track nested sheets as well.
let visibleModals = 0;
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function useModalVisible() {
  return useSyncExternalStore(
    subscribe,
    () => visibleModals > 0,
    () => false,
  );
}
export function AppModal({ animationType = "slide", ...props }: ModalProps) {
  useLayoutEffect(() => {
    if (props.visible === false) return;
    visibleModals++;
    listeners.forEach((notify) => notify());
    return () => {
      visibleModals--;
      listeners.forEach((notify) => notify());
    };
  }, [props.visible]);
  const reduced = useReducedMotion();
  return (
    <Modal {...props} animationType={reduced ? "none" : animationType}>
      {props.children}
      {props.visible !== false && <DaysToastHost modal />}
    </Modal>
  );
}
export function Reveal({ children, style, ...rest }: ViewProps) {
  return (
    <Animated.View
      {...rest}
      style={style}
      entering={FadeInDown.duration(motion.change).reduceMotion(
        ReduceMotion.System,
      )}
      exiting={FadeOut.duration(motion.micro).reduceMotion(ReduceMotion.System)}
    >
      {children}
    </Animated.View>
  );
}
export function Selection({
  active,
  children,
  style,
}: {
  active: boolean;
  children: ReactNode;
  style?: ViewProps["style"];
}) {
  const scale = useSharedValue(1);
  useEffect(() => {
    if (active)
      scale.value = withSequence(
        ReduceMotion.System,
        withTiming(0.91, { duration: 65 }),
        withTiming(1, { duration: 95 }),
      );
    else scale.value = 1;
  }, [active, scale]);
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}
