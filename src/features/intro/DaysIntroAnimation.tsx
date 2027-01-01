import { Component, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import {
  AccessibilityInfo, AppState, Image, Platform, StyleSheet, Text, useWindowDimensions,
} from "react-native";
import { usePathname } from "expo-router";
import * as Splash from "expo-splash-screen";
import { isLoaded } from "expo-font";
import { observeLaunchTap } from "@/services/intro/launch";
import { brandColors } from "@/theme/tokens";
import Animated, {
  cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useReducedMotion,
  useSharedValue, withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { initial, startupEvent, transition, type Startup } from "./machine";
import { exitMs, frame, geometry, revealMs } from "./motion";

export type { Startup };
type Props = { startup: Startup; finish: () => void };

if (Platform.OS !== "web") void Splash.preventAutoHideAsync().catch(() => {});
let introStarted = false;
let splashHidden = false;

function hideSplash() {
  if (splashHidden) return;
  splashHidden = true;
  void Splash.hideAsync().catch(() => { splashHidden = false; });
}

// Keep errors in the optional overlay isolated from the mounted Router tree.
export class DaysIntroAnimation extends Component<Props> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() {
    hideSplash();
    this.props.finish();
  }
  render() { return this.state.failed ? null : <Playback {...this.props} />; }
}

function Playback({ startup, finish }: Props) {
  const [{ phase, runId, skip }, send] = useReducer(transition, initial);
  const redirect = usePathname() === "/notification";
  const reduced = useReducedMotion();
  const owner = useRef(false);
  const completed = useRef(false);
  const [image, setImage] = useState<"loading" | "loaded" | "failed">("loading");
  const [laidOut, layout] = useState(false);
  const elapsed = useSharedValue(0);
  const opacity = useSharedValue(1);

  useLayoutEffect(() => {
    // Strict Mode replays effects on the same owner. A remounted root skips playback.
    if (!introStarted) {
      owner.current = true;
      introStarted = true;
    }
    send({ event: owner.current ? "START" : "SKIP" });
    const change = (status: string) => {
      if (status === "active") send({ event: "FOREGROUND" });
      if (status === "background") send({ event: "BACKGROUND" });
    };
    const app = AppState.addEventListener("change", change);
    if (AppState.currentState) change(AppState.currentState);
    const motion = AccessibilityInfo.addEventListener("reduceMotionChanged", enabled => {
      if (enabled) send({ event: "REDUCE_MOTION" });
    });
    const unsubscribe = observeLaunchTap(() => send({ event: "SKIP" }));
    return () => {
      unsubscribe();
      app.remove();
      motion.remove();
    };
  }, []);

  useLayoutEffect(() => {
    const event = startupEvent(startup, redirect);
    if (event === "PENDING") send({ event });
    if (redirect) send({ event: "SKIP" });
    if (reduced) send({ event: "REDUCE_MOTION" });
    if (event !== "PENDING") send({ event });
  }, [startup, redirect, reduced]);

  useEffect(() => {
    // Existing theme/session recovery runs first (8s + 25s).
    const timer = setTimeout(() => send({ event: "INIT_ERROR" }), 35000);
    return () => clearTimeout(timer);
  }, []);

  useLayoutEffect(() => {
    if (!laidOut || phase === "IDLE") return;
    // The native blank splash and this opaque overlay have the same background.
    hideSplash();
    if (phase === "PREPARE" && image === "loaded") send({ event: "RESOURCES_READY", runId });
  }, [phase, runId, laidOut, image]);

  useLayoutEffect(() => {
    if (phase === "COMPLETED" && !completed.current) {
      completed.current = true;
      hideSplash();
      finish();
    }
    if (phase === "FALLBACK" || phase === "SUSPENDED") {
      opacity.value = 1;
      elapsed.value = revealMs;
    }
    if (phase === "PREPARE") {
      const timeout = setTimeout(() => {
        setImage("failed");
        send({ event: "ANIMATION_ERROR", runId });
      }, 4500);
      return () => clearTimeout(timeout);
    }
    if (phase !== "SOFT_FADE" && phase !== "EXIT") return;

    // Cancelling the reveal leaves its current pose intact during the crossfade.
    const exit = phase === "EXIT";
    const clock = exit ? opacity : elapsed;
    const duration = exit ? exitMs : revealMs;
    let active = true;
    const done = () => {
      if (active) send({ event: exit ? "EXIT_FINISHED" : "FADE_FINISHED", runId });
    };
    const fail = () => {
      if (active) send({ event: "ANIMATION_ERROR", runId });
    };
    // A delayed UI-to-JS callback must not leave an invisible overlay blocking input.
    const timeout = exit ? setTimeout(done, exitMs) : setTimeout(fail, revealMs + 250);
    try {
      clock.value = withTiming(exit ? 0 : revealMs, {
        duration, easing: Easing.linear, reduceMotion: ReduceMotion.System,
      }, finished => {
        if (finished) scheduleOnRN(done);
      });
    } catch {
      fail();
    }
    return () => {
      active = false;
      clearTimeout(timeout);
      cancelAnimation(clock);
    };
  }, [phase, runId, elapsed, opacity, finish]);

  const { width, height } = useWindowDimensions();
  const g = geometry(width, height);
  const overlay = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const group = useAnimatedStyle(() => {
    const pose = frame(elapsed.value);
    return { opacity: pose.opacity, transform: [{ scale: pose.scale }] };
  });
  const broken = image === "failed";
  return (
    <Animated.View accessibilityViewIsModal accessibilityLabel="DAYS" accessible
      onLayout={() => layout(true)} style={[styles.overlay, overlay]}>
      {!skip && phase !== "IDLE" && phase !== "COMPLETED" && (
        <Animated.View style={[{ width: g.image, height: broken ? g.lineHeight : g.groupHeight }, group]}>
          {!broken && (
            <Image
              accessible={false}
              source={require("../../../assets/brand/days-splash.png")}
              fadeDuration={0}
              onLoad={() => setImage("loaded")}
              onError={() => { setImage("failed"); send({ event: "ANIMATION_ERROR" }); }}
              style={{ width: g.image, height: g.image, position: "absolute", top: -g.padding }}
            />
          )}
          <Text allowFontScaling={false} style={[styles.name, { fontSize: g.fontSize, lineHeight: g.lineHeight },
            isLoaded("Bold") ? { fontFamily: "Bold" } : { fontWeight: "700" }]}>DAYS</Text>
        </Animated.View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: brandColors.midnight,
    justifyContent: "center", alignItems: "center", overflow: "hidden" },
  name: { position: "absolute", bottom: 0, width: "100%", textAlign: "center",
    includeFontPadding: false, color: brandColors.ivory, letterSpacing: 3, paddingLeft: 3 },
});
