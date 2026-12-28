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
import { capsuleColors, dark } from "@/theme/tokens";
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
  const paint = colors === dark ? capsuleColors.dark : capsuleColors.light;
  const { pulse } = useSettings();
  const { buildHref } = useLinkBuilder();
  const index = state.index;
  // Animate in tab units so a fold/resize immediately uses the new geometry.
  const position = useSharedValue(index);
  const slot = layout?.slot ?? 0;
  useEffect(() => {
    position.value = withTiming(index, {
      duration: 210,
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
        alignSelf: "center",
        bottom,
        width,
        height,
        padding,
        borderRadius: height / 2,
        borderWidth: 1,
        borderColor: paint.border,
        backgroundColor: paint.surface,
        boxShadow: paint.shadow,
      }}
    >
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
              left: 0,
              top: 0,
              bottom: 0,
              width: slot,
              borderRadius: height / 2,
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
