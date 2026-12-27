import { secret } from "@/services/friends/registry";
import { useEffect, useState } from "react";
import {
  AccessibilityInfo,
  Image,
  Platform,
  Pressable,
  View,
} from "react-native";
import { usePathname } from "expo-router";
import {
  friends,
  poses,
  type FriendId,
  type Pose,
} from "@/services/friends/registry";
import { useFriends } from "./Store";
import { sprites } from "./assets";

export function useMotion() {
  const [reduced, set] = useState<boolean>();
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (live) set(v);
      })
      .catch(() => set(true));
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", set);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return reduced === undefined ? undefined : !reduced;
}
function useFrame(pose: Pose, run: boolean) {
  const [frame, set] = useState(0);
  useEffect(() => {
    set(0);
    if (!run) return;
    let tick = 0;
    let timer: ReturnType<typeof setTimeout>;
    function advance() {
      const delay =
        pose === "IDLE"
          ? tick === 0
            ? 4500
            : 130
          : pose === "SLEEP" || pose === "OFFLINE" || pose === "EMPTY"
            ? 780
            : pose === "BUSY"
              ? 220
              : 270;
      timer = setTimeout(() => {
        tick = (tick + 1) % 4;
        set(tick);
        advance();
      }, delay);
    }
    advance();
    return () => clearTimeout(timer);
  }, [pose, run]);
  return run ? frame : 0;
}
export function Sprite({
  id,
  pose = "IDLE",
  size = 64,
  animate = true,
}: {
  id: FriendId;
  pose?: Pose;
  size?: number;
  animate?: boolean;
}) {
  const { value, active, canUse } = useFriends();
  const motion = useMotion();
  const [failure, fail] = useState(0);
  useEffect(() => fail(0), [id]);
  const frame = useFrame(
    pose,
    active &&
      !!motion &&
      animate &&
      value.character_animation_enabled &&
      failure === 0,
  );
  const sheet = sprites[id]?.sheet;
  const fallback = failure > 0 || !sheet;
  if (failure >= 3 || (secret(id) && !canUse(id))) return null;
  const source = fallback
    ? failure === 2
      ? sprites.momo.static
      : (sprites[id]?.static ?? sprites.momo.static)
    : sheet;
  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, overflow: "hidden" }}
    >
      <Image
        accessible={false}
        source={source}
        resizeMode="stretch"
        resizeMethod="none"
        fadeDuration={0}
        onError={() => fail((n) => n + 1)}
        style={[
          {
            position: "absolute",
            width: fallback ? size : size * 4,
            height: fallback ? size : size * poses.length,
            left: fallback ? 0 : -frame * size,
            top: fallback ? 0 : -Math.max(0, poses.indexOf(pose)) * size,
          },
          Platform.OS === "web"
            ? ({ imageRendering: "pixelated" } as object)
            : null,
        ]}
      />
    </View>
  );
}
export function Companion({
  pose = "IDLE",
  size = 48,
  route,
  touch = false,
}: {
  pose?: Pose;
  size?: number;
  route: string;
  touch?: boolean;
}) {
  const { id, value, react, reaction, offline, onboarding } = useFriends();
  const path = usePathname();
  if (!id) return null;
  const state =
    reaction?.pose === "ERROR"
      ? "ERROR"
      : pose === "COMPLETE"
        ? "COMPLETE"
        : (reaction?.pose ?? (offline && pose !== "DDAY" ? "OFFLINE" : pose));
  const art = (
    <Sprite
      id={id}
      size={size}
      pose={state}
      animate={!onboarding && path === route}
    />
  );
  return touch ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        (value.character_custom_name ?? friends[id][0]) + "에게 인사하기"
      }
      onPress={() => react("MORNING")}
    >
      {art}
    </Pressable>
  ) : (
    art
  );
}
