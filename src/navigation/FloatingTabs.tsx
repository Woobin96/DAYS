import { BlurView } from "expo-blur";
import type { Tabs } from "expo-router";
import {
  PlatformPressable,
  useLinkBuilder,
} from "expo-router/react-navigation";
import { type ComponentProps, useEffect } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSettings } from "@/features/account/Settings";
import { useTheme } from "@/theme";
import { dark } from "@/theme/tokens";
import { liquidFrame } from "./metrics";
import { useTabLayout } from "./TabLayout";

// PlatformPressable creates a default Android ripple even without pressColor.
// Keep its link handling on web only. The liquid indicator owns selection.
const TabButton = Platform.OS === "web" ? PlatformPressable : Pressable;

const capsuleColors = {
  light: {
    surface: "#FFFFFF",
    border: "#E9E3DC",
    pill: "#FFE9DA",
    active: "#D97739",
    inactive: "#8C8782",
    activeLabel: "#AA4818",
    inactiveLabel: "#6F6964",
    shadow: "0px 3px 10px rgba(0,0,0,0.08)",
  },
  dark: {
    surface: "#24262C",
    border: "#35373D",
    pill: "#493125",
    active: "#FF9355",
    inactive: "#A6A6AA",
    activeLabel: "#FF9355",
    inactiveLabel: "#A6A6AA",
    shadow: "0px 3px 10px rgba(0,0,0,0.18)",
  },
} as const;

// Critically damped. Retarget the same two springs, including their velocity.
function glide(index: number, frequency: number) {
  return withSpring(index, {
    mass: 1,
    stiffness: frequency ** 2,
    damping: 2 * frequency,
    energyThreshold: 0.0001,
    overshootClamping: true,
    reduceMotion: ReduceMotion.System,
  });
}

type Props = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

export function FloatingTabs({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: Props) {
  const layout = useTabLayout();
  const { colors, fonts } = useTheme();
  const paint = colors === dark ? capsuleColors.dark : capsuleColors.light;
  const { pulse } = useSettings();
  const { buildHref } = useLinkBuilder();
  const index = state.index;
  // Animate in tab units so a fold/resize immediately uses the new geometry.
  const head = useSharedValue(index);
  const tail = useSharedValue(index);
  const slot = layout?.slot ?? 0;
  const diameter = layout?.diameter ?? 0;
  useEffect(() => {
    head.value = glide(index, 48);
    tail.value = glide(index, 34);
  }, [index, head, tail]);
  const slide = useAnimatedStyle(() => {
    const { translateX, scaleX, scaleY } = liquidFrame(
      head.value,
      tail.value,
      slot,
      diameter,
    );
    return { transform: [{ translateX }, { scaleX }, { scaleY }] };
  }, [head, tail, slot, diameter]);
  if (!layout || layout.hidden) return null;
  const { height, width, bottom, padding, label, scale } = layout;
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        alignSelf: "center",
        bottom,
        width,
        height,
        padding,
        borderRadius: height / 2,
        borderWidth: 1,
        borderColor: paint.border,
        boxShadow: paint.shadow,
      }}
    >
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { borderRadius: height / 2, overflow: "hidden" },
        ]}
      >
        {Platform.OS !== "android" && (
          <BlurView
            style={StyleSheet.absoluteFill}
            tint={colors === dark ? "dark" : "light"}
            intensity={38}
          />
        )}
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor:
                paint.surface + (Platform.OS === "android" ? "F0" : "CE"),
            },
          ]}
        />
      </View>
      <View
        role="tablist"
        pointerEvents="box-none"
        style={{ flex: 1, flexDirection: "row" }}
      >
        <Animated.View
          testID="tab-indicator"
          pointerEvents="none"
          style={[
            {
              position: "absolute",
              left: (slot - diameter) / 2,
              top: (height - 2 * (padding + 1) - diameter) / 2,
              width: diameter,
              height: diameter,
              borderRadius: diameter / 2,
              backgroundColor: paint.pill,
            },
            slide,
          ]}
        />
        {state.routes.map((route, i) => {
          const focused = index === i;
          const { options } = descriptors[route.key];
          const title = options.title ?? route.name;
          const color = focused ? paint.active : paint.inactive;
          return (
            <TabButton
              key={route.key}
              role="tab"
              accessibilityRole="tab"
              accessibilityLabel={options.tabBarAccessibilityLabel ?? title}
              accessibilityState={{ selected: focused }}
              aria-selected={focused}
              {...(Platform.OS === "web" && {
                href: buildHref(route.name, route.params),
                pressOpacity: 1,
              })}
              onPress={() => {
                const event = emitter.emit({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  navigateToTab(route.key);
                  pulse();
                }
              }}
              onLongPress={() =>
                emitter.emit({ type: "tabLongPress", target: route.key })
              }
              style={{
                backgroundColor: "transparent",
                ...(Platform.OS === "web" && { WebkitTapHighlightColor: "transparent" }),
                ...(Platform.OS === "ios" && { cursor: "pointer" }),
                flex: 1,
                minWidth: 0,
                alignItems: "center",
                justifyContent: "center",
                gap: 2,
                borderRadius: height / 2,
                overflow: "hidden",
              }}
            >
              {options.tabBarIcon?.({ focused, color, size: 22 })}
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={scale}
                adjustsFontSizeToFit
                style={{
                  fontSize: label,
                  color: focused ? paint.activeLabel : paint.inactiveLabel,
                  includeFontPadding: false,
                  fontFamily: fonts
                    ? focused
                      ? "SemiBold"
                      : "Medium"
                    : undefined,
                  fontWeight: fonts ? undefined : focused ? "600" : "400",
                }}
              >
                {title}
              </Text>
            </TabButton>
          );
        })}
      </View>
    </View>
  );
}
