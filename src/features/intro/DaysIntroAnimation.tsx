import { Component, useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { AccessibilityInfo, AppState, Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import * as Splash from "expo-splash-screen";
import { isLoaded } from "expo-font";
import { brandColors } from "@/theme/tokens";
import Animated, {
  cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useDerivedValue,
  useReducedMotion, useSharedValue, withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { initial, transition, type Event } from "./machine";
import { revealEnd, total, frame, geometry } from "./motion";

export type Startup = "loading" | "routing" | "ready" | "error";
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

const timeline = {
  FADE_IN: [revealEnd, revealEnd, "REVEAL_FINISHED"],
  EXIT: [total, total - revealEnd, "EXIT_FINISHED"],
} as const;

function Playback({ startup, finish }: Props) {
  const [state, send] = useReducer(transition, initial);
  const { phase, animationRunId } = state;
  const [loaded, load] = useState(false);
  const [broken, setBroken] = useState(false);
  const [laidOut, layout] = useState(false);
  const reduced = useReducedMotion();
  const ms = useSharedValue(reduced ? revealEnd : 0);
  const mounted = useRef(false);
  const owner = useRef(false);
  const introCompleted = useRef(false);
  const emit = useCallback((event: Event, runId?: number) => {
    if (mounted.current) send({ event, runId });
  }, []);

  useLayoutEffect(() => {
    mounted.current = true;
    // A Strict Mode effect replay keeps this ref. A new root never replays the intro.
    if (!introStarted) {
      owner.current = true;
      introStarted = true;
    }
    emit(owner.current ? "INTRO_REQUIRED" : "INTRO_NOT_REQUIRED");
    const change = (status: string) => emit(status === "active" ? "APP_FOREGROUND" : "APP_BACKGROUND");
    const app = AppState.addEventListener("change", change);
    if (AppState.currentState) change(AppState.currentState);
    const motion = AccessibilityInfo.addEventListener("reduceMotionChanged", enabled => {
      if (enabled) emit("REDUCE_MOTION");
    });
    return () => {
      mounted.current = false;
      app.remove();
      motion.remove();
    };
  }, [emit]);

  const waiting = startup === "loading" || startup === "routing";
  useEffect(() => {
    if (!waiting) return;
    // Theme (8s) + session (25s) have their own recovery screens.
    const initTimer = setTimeout(() => emit("APP_INIT_ERROR"), 35000);
    return () => clearTimeout(initTimer);
  }, [waiting, emit]);

  useLayoutEffect(() => {
    if (startup === "error") emit("APP_INIT_ERROR");
    if (startup === "routing" || startup === "ready") {
      emit(startup === "ready" ? "ROUTE_RESOLVED" : "ROUTE_PENDING");
      emit("APP_READY");
    }
  }, [startup, emit]);

  const playing = phase === "FADE_IN";
  const preparing = phase === "PREPARE";
  const exiting = phase === "EXIT";
  useLayoutEffect(() => {
    if (!playing && !exiting && !preparing) return;
    // Gate waiting consumes no animation budget. Protect the exit separately.
    const timer = setTimeout(() => {
      if (preparing) setBroken(true);
      emit("ANIMATION_TIMEOUT");
    }, exiting ? 1000 : preparing ? 4500 : revealEnd + 1000);
    return () => clearTimeout(timer);
  }, [playing, exiting, preparing, emit]);

  useLayoutEffect(() => {
    if (!__DEV__ || (phase !== "PREPARE" && phase !== "READY_GATE")) return;
    const start = performance.now();
    return () => console.info("[DAYS intro]", phase, Math.round(performance.now() - start), "ms");
  }, [phase]);

  useLayoutEffect(() => {
    if (phase !== "PREPARE" || !loaded || !laidOut) return;
    const id = requestAnimationFrame(() => {
      hideSplash();
      emit(reduced ? "REDUCE_MOTION" : "RESOURCES_READY", animationRunId);
    });
    return () => cancelAnimationFrame(id);
  }, [phase, loaded, laidOut, reduced, animationRunId, emit]);

  useLayoutEffect(() => {
    if (phase === "COMPLETED") {
      if (!introCompleted.current) {
        introCompleted.current = true;
        hideSplash();
        finish();
      }
      return;
    }
    if (phase === "FALLBACK" || phase === "SUSPENDED" || phase === "READY_GATE") {
      ms.value = revealEnd;
      hideSplash();
      if (phase === "FALLBACK") emit("FALLBACK_READY", animationRunId);
      if (phase === "READY_GATE")
        emit(AppState.currentState === "active" ? "CHECK_GATE" : "APP_BACKGROUND", animationRunId);
      return;
    }
    if (phase === "IDLE" || phase === "PREPARE") return;
    let activeAnimation = true;
    const done = (event: Event) => {
      if (activeAnimation) emit(event, animationRunId);
    };
    const [target, duration, event] = timeline[phase];
    const config = { duration, easing: Easing.linear, reduceMotion: ReduceMotion.Never };
    try {
      ms.value = withTiming(target, config, finished => {
        if (finished) scheduleOnRN(done, event);
      });

    } catch {
      done("ANIMATION_ERROR");
    }
    return () => {
      activeAnimation = false;
      cancelAnimation(ms);
    };
  }, [phase, animationRunId, ms, emit, finish]);

  const { width, height } = useWindowDimensions();
  const g = geometry(width, height);
  const pose = useDerivedValue(() => frame(ms.value));
  const overlay = useAnimatedStyle(() => ({ opacity: pose.value.overlay }));
  const logo = useAnimatedStyle(() => ({ opacity: pose.value.logo }));
  const brand = useAnimatedStyle(() => ({ opacity: pose.value.name }));

  return (
    <Animated.View accessibilityViewIsModal accessibilityLabel="DAYS" accessible
      onLayout={() => layout(true)} style={[styles.overlay, overlay]}>
      {!broken && (
        <Animated.Image
          accessible={false}
          source={require("../../../assets/brand/days-splash.png")}
          fadeDuration={0}
          onLoad={() => load(true)}
          onError={() => { setBroken(true); emit("ANIMATION_ERROR"); }}
          style={[{ width: g.image, height: g.image }, logo]}
        />
      )}
      <Animated.View style={[!broken && { position: "absolute", top: "50%", marginTop: g.nameTop }, brand]}>
        <Text allowFontScaling={false} style={[styles.name, { fontSize: g.fontSize },
          isLoaded("Bold") ? { fontFamily: "Bold" } : { fontWeight: "700" }]}>DAYS</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: brandColors.midnight,
    justifyContent: "center", alignItems: "center", overflow: "hidden" },
  name: { color: brandColors.ivory, letterSpacing: 3, paddingLeft: 3 },
});
