import { Children, type ReactNode } from "react";
import { View, Pressable } from "react-native";
import { Image } from "expo-image";
import { useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import {
  AppText,
  AppSwitch,
  AppDivider,
  Row,
  type IconName,
} from "@/components";
import { useTheme } from "@/theme";

export function Group({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <AppText
        variant="caption"
        accessibilityRole="header"
        style={{
          color: colors.muted,
          letterSpacing: 1.2,
          fontWeight: "600",
          paddingLeft: 4,
        }}
      >
        {title}
      </AppText>
      <View
        style={{
          borderRadius: 16,
          paddingHorizontal: 16,
          backgroundColor: colors.surface,
        }}
      >
        {Children.toArray(children).map((child, i) => (
          <View key={i}>
            {i !== 0 && <AppDivider />}
            {child}
          </View>
        ))}
      </View>
    </View>
  );
}
export function Item({
  icon,
  label,
  value,
  onPress,
  toggle,
  selected,
  muted = false,
}: {
  icon?: IconName;
  label: string;
  value?: string;
  onPress?: () => void;
  toggle?: (v: boolean) => void;
  selected?: boolean;
  muted?: boolean;
}) {
  const { colors } = useTheme();
  const layout = (
    <Row style={{ minHeight: 54, paddingVertical: toggle ? 3 : 12, gap: 10 }}>
      {icon && (
        <Feather
          size={18}
          color={muted ? colors.muted : colors.primary}
          name={icon}
        />
      )}
      <AppText style={{ flex: 1, color: muted ? colors.muted : colors.text }}>
        {label}
      </AppText>
      {value && (
        <AppText
          style={{ maxWidth: "48%", textAlign: "right", color: colors.muted }}
        >
          {value}
        </AppText>
      )}
      {toggle ? (
        <AppSwitch
          accessibilityLabel={label}
          value={selected}
          thumbColor={selected ? colors.onPrimary : colors.surface}
          onValueChange={toggle}
          disabled={muted}
        />
      ) : selected ? (
        <Feather name="check" size={18} color={colors.primary} />
      ) : onPress && selected === undefined ? (
        <Feather name="chevron-right" size={16} color={colors.muted} />
      ) : null}
    </Row>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.55 : 1 })}
    >
      {layout}
    </Pressable>
  ) : (
    layout
  );
}
export function Hint({
  children,
  error = false,
}: {
  children: ReactNode;
  error?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <AppText
      accessibilityLiveRegion="polite"
      style={{ color: error ? colors.error : colors.muted, lineHeight: 22 }}
    >
      {children}
    </AppText>
  );
}
export function Avatar({
  uri,
  name,
  size = 64,
}: {
  uri?: string | null;
  name: string;
  size?: number;
}) {
  const { colors } = useTheme();
  const [failed, fail] = useState("");
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.primary + "20",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      {uri &&
      uri !== failed &&
      /^(https:\/\/|data:image\/jpeg;base64,)/.test(uri) ? (
        <Image
          cachePolicy="none"
          source={uri}
          onError={() => fail(uri)}
          style={{ width: size, height: size }}
        />
      ) : (
        <AppText variant="h1" style={{ color: colors.primary }}>
          {Array.from(name)[0] || "D"}
        </AppText>
      )}
    </View>
  );
}
