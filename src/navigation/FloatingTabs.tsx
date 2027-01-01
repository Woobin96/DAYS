import type { Tabs } from "expo-router";
import {
  PlatformPressable,
  useLinkBuilder,
} from "expo-router/react-navigation";
import { type ComponentProps, useEffect } from "react";
import { Text, View } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSettings } from "@/features/account/Settings";
import { useTheme } from "@/theme";
import { motion } from "@/theme/tokens";
import { useTabLayout } from "./TabLayout";

type Props = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

export function FloatingTabs({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: Props) {
  const layout = useTabLayout();
  const { colors, fonts } = useTheme();
  const paint = {
    active: colors.text,
    inactive: colors.muted,
    ripple: colors.selected,
  };
  const { pulse } = useSettings();
  const { buildHref } = useLinkBuilder();
  const index = state.index;
  // Animate in tab units so a fold/resize immediately uses the new geometry.
  const position = useSharedValue(index);
  const slot = layout?.slot ?? 0;
  useEffect(() => {
    position.value = withTiming(index, {
      duration: motion.change,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
  }, [index, position]);
  const slide = useAnimatedStyle(
    () => ({ transform: [{ translateX: position.value * slot }] }),
    [position, slot],
  );
  if (!layout || layout.hidden) return null;
  const { height, width, bottom, padding, label, scale } = layout;
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        height: height + bottom,
        paddingBottom: bottom,
        alignItems: "center",
        backgroundColor: colors.surface,
        borderTopWidth: 1,
        borderColor: colors.border,
      }}
    >
      <View
        role="tablist"
        pointerEvents="box-none"
        style={{
          width: width - 2 * (padding + 1),
          flex: 1,
          flexDirection: "row",
        }}
      >
        <Animated.View
          testID="tab-indicator"
          pointerEvents="none"
          style={[
            {
              position: "absolute",
              left: (slot - 28) / 2,
              top: 0,
              height: 3,
              width: 28,
              borderRadius: 2,
              backgroundColor: colors.accent,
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
            <PlatformPressable
              key={route.key}
              role="tab"
              accessibilityRole="tab"
              accessibilityLabel={options.tabBarAccessibilityLabel ?? title}
              accessibilityState={{ selected: focused }}
              aria-selected={focused}
              href={buildHref(route.name, route.params)}
              pressOpacity={0.72}
              pressColor={paint.ripple}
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
                flex: 1,
                minWidth: 0,
                alignItems: "center",
                justifyContent: "center",
                gap: 4,
                borderRadius: 8,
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
                  color,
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
            </PlatformPressable>
          );
        })}
      </View>
    </View>
  );
}
