import { DaysToastHost } from "./DaysToast";
import { useEffect, type ReactNode } from "react";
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

export function AppModal({ animationType = "slide", ...props }: ModalProps) {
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
