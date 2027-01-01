import { usePage } from "./Layout";
import { Selection, Reveal, AppModal } from "./Motion";
import { brandColors } from "@/theme/tokens";
import { useState } from "react";
import { useTabInset } from "@/navigation/TabLayout";

import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  Pressable,
  TextInput,
  ActivityIndicator,
  Switch,
  type TextProps,
  type TextInputProps,
  type SwitchProps,
  type ViewProps,
} from "react-native";
import type { ComponentProps, ReactNode } from "react";
import Feather from "@expo/vector-icons/Feather";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@/theme";
import { typography, radius } from "@/theme/tokens";
export type IconName = ComponentProps<typeof Feather>["name"];
export function AppText({
  variant = "body",
  style,
  ...props
}: TextProps & { variant?: keyof typeof typography }) {
  const { colors, fonts } = useTheme();
  const [fontSize, fontFamily, fontWeight] = typography[variant];
  return (
    <Text
      {...props}
      style={[
        {
          color: colors.text,
          fontSize,
          lineHeight: Math.ceil(fontSize * (fontSize >= 22 ? 1.24 : 1.44)),
          letterSpacing: fontSize >= 22 ? -0.8 : fontSize >= 15 ? -0.3 : 0,
          fontVariant: ["tabular-nums"],
          ...(fonts ? { fontFamily } : { fontWeight }),
        },
        style,
      ]}
    />
  );
}
export function AppScreen({
  children,
  full = false,
  onRefresh,
  refreshing = false,
  header,
  wide,
}: {
  children: ReactNode;
  full?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  header?: ReactNode;
  wide?: boolean;
}) {
  const inset = useTabInset();
  const page = usePage();
  const maxWidth = wide && page.wide ? 1120 : 688;
  const { colors } = useTheme();
  return (
    <SafeAreaView
      edges={
        full ? ["top", "left", "right", "bottom"] : ["top", "left", "right"]
      }
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      {header && (
        <View
          style={{
            width: "100%",
            maxWidth,
            alignSelf: "center",
            paddingHorizontal: page.gutter,
            paddingTop: 8,
            paddingBottom: 4,
          }}
        >
          {header}
        </View>
      )}
      <ScrollView
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          ) : undefined
        }
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1 }}
      >
        <View
          style={{
            width: "100%",
            maxWidth,
            alignSelf: "center",
            paddingHorizontal: page.gutter,
            paddingTop: full ? 20 : 12,
            paddingBottom: full ? 48 : inset + 24,
            gap: 20,
            flexGrow: 1,
          }}
        >
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
export function Row({ style, ...props }: ViewProps) {
  return (
    <View
      {...props}
      style={[{ flexDirection: "row", alignItems: "center", gap: 12 }, style]}
    />
  );
}
export function AppHeader({
  title,
  right,
}: {
  title: string;
  right?: ReactNode;
}) {
  const { narrow } = usePage();
  return (
    <Row style={{ minHeight: 48, gap: 4, flexWrap: "wrap" }}>
      <AppText
        accessibilityRole="header"
        variant={narrow ? "h2" : "h1"}
        style={{ flexGrow: 1, flexShrink: 1, letterSpacing: -0.8 }}
      >
        {title}
      </AppText>
      {right}
    </Row>
  );
}
export function SectionHeader({ children }: { children: ReactNode }) {
  return (
    <AppText accessibilityRole="header" variant="h3">
      {children}
    </AppText>
  );
}
export function AppCard({ style, ...props }: ViewProps) {
  const { colors } = useTheme();
  return (
    <View
      {...props}
      style={[
        {
          padding: 16,
          borderRadius: radius.card,
          backgroundColor: colors.surface,
          gap: 12,
        },
        style,
      ]}
    />
  );
}
type Action = { label: string; onPress?: () => void };
export function AppButton({
  label,
  onPress,
  tone = "default",
}: Action & { tone?: "default" | "accent" | "quiet" | "danger" }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={!onPress}
      accessibilityState={{ disabled: !onPress }}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 48,
        flexShrink: 1,
        padding: 12,
        justifyContent: "center",
        alignItems: "center",
        borderRadius: radius.large,
        backgroundColor:
          !onPress || tone === "quiet"
            ? colors.secondary
            : tone === "accent"
              ? colors.accent
              : tone === "danger"
                ? colors.error
                : colors.text,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <AppText
        variant="large"
        style={{
          textAlign: "center",
          color: !onPress
            ? colors.muted
            : tone === "quiet"
              ? colors.text
              : tone === "accent"
                ? brandColors.midnight
                : colors.background,
        }}
      >
        {label}
      </AppText>
    </Pressable>
  );
}
export function AppIconButton({
  label,
  onPress,
  icon,
}: Action & { icon: IconName }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      disabled={!onPress}
      accessibilityState={{ disabled: !onPress }}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.secondary : "transparent",
        borderRadius: radius.large,
        width: 48,
        height: 48,
        alignItems: "center",
        justifyContent: "center",
      })}
    >
      <Feather
        name={icon}
        size={22}
        color={onPress ? colors.textSecondary : colors.muted}
        allowFontScaling={false}
      />
    </Pressable>
  );
}
export function AppChip({
  label,
  onPress,
  selected,
}: Action & { selected: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({
        flexGrow: 1,
        flexShrink: 1,
        minHeight: 48,
        minWidth: 48,
        justifyContent: "center",
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Selection
        active={selected}
        style={{
          borderRadius: radius.medium,
          paddingVertical: 8,
          paddingHorizontal: 12,
          alignItems: "center",
          backgroundColor: selected ? colors.selected : colors.secondary,
        }}
      >
        <AppText
          variant={selected ? "label" : "caption"}
          style={{
            textAlign: "center",
            color: selected ? colors.primary : colors.textSecondary,
          }}
        >
          {label}
        </AppText>
      </Selection>
    </Pressable>
  );
}
export function AppDivider() {
  return (
    <View style={{ height: 1, backgroundColor: useTheme().colors.border }} />
  );
}
export function AppTextInput({ style, ...props }: TextInputProps) {
  const { colors, fonts } = useTheme();
  const [focus, set] = useState(false);
  return (
    <TextInput
      placeholderTextColor={colors.muted}
      selectionColor={colors.accent + "77"}
      {...props}
      onFocus={(e) => {
        set(true);
        props.onFocus?.(e);
      }}
      onBlur={(e) => {
        set(false);
        props.onBlur?.(e);
      }}
      style={[
        {
          minHeight: 48,
          padding: 12,
          fontSize: 16,
          fontFamily: fonts ? "Regular" : undefined,
          color: colors.text,
          borderWidth: 1,
          borderColor: focus ? colors.primary : colors.border,
          backgroundColor: colors.surface,
          borderRadius: radius.medium,
        },
        style,
      ]}
    />
  );
}
export function AppSwitch(props: SwitchProps) {
  const { colors } = useTheme();
  return (
    <View style={{ minHeight: 48, justifyContent: "center" }}>
      <Switch
        hitSlop={10}
        trackColor={{ true: colors.primary, false: colors.disabled }}
        thumbColor={colors.onPrimary}
        {...props}
      />
    </View>
  );
}
export function AppCheckbox({
  label,
  onPress,
  checked,
}: Action & { checked: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress}
      style={{ minHeight: 48, justifyContent: "center" }}
    >
      <Row>
        <Feather
          name={checked ? "check-square" : "square"}
          color={colors.primary}
          size={22}
        />
        <AppText style={{ flex: 1 }}>{label}</AppText>
      </Row>
    </Pressable>
  );
}
export function AppSkeleton() {
  return (
    <View
      style={{
        height: 16,
        borderRadius: radius.small,
        backgroundColor: useTheme().colors.border,
      }}
    />
  );
}
export function EmptyState({
  icon,
  message,
}: {
  icon: IconName;
  message: string;
}) {
  const { colors } = useTheme();
  return (
    <Row style={{ minHeight: 72, paddingVertical: 12 }}>
      <Feather name={icon} color={colors.muted} size={21} />
      <AppText style={{ color: colors.muted, flex: 1 }}>{message}</AppText>
    </Row>
  );
}
export function ErrorState({ message }: { message: string }) {
  return (
    <AppText
      accessibilityRole="alert"
      style={{ color: useTheme().colors.error }}
    >
      {message}
    </AppText>
  );
}
export function LoadingIndicator() {
  return <ActivityIndicator color={useTheme().colors.primary} />;
}
export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
}
export interface ConfirmDialogProps extends BottomSheetProps {
  title: string;
  onConfirm: () => void;
}
export interface ToastProps {
  message: string;
  kind: "success" | "error";
  onDismiss: () => void;
}
export function EmptySection({
  title,
  icon,
  message,
}: {
  title: string;
  icon: IconName;
  message: string;
}) {
  return (
    <View style={{ gap: 12 }}>
      <SectionHeader>{title}</SectionHeader>
      <EmptyState icon={icon} message={message} />
    </View>
  );
}

export function Segments({
  heading = false,
  labels,
  index,
  select,
}: {
  labels: readonly string[];
  heading?: boolean;
  index: number;
  select: (index: number) => void;
}) {
  const { colors } = useTheme();
  const { narrow } = usePage();
  return (
    <Row
      accessibilityRole="tablist"
      style={{
        gap: heading ? (narrow ? 8 : 16) : 0,
        borderBottomWidth: heading ? 0 : 1,
        borderColor: colors.border,
        flexWrap: "wrap",
      }}
    >
      {labels.map((label, i) => (
        <Pressable
          key={label}
          accessibilityRole="tab"
          accessibilityState={{ selected: i === index }}
          onPress={() => select(i)}
          style={{
            flex: heading ? undefined : 1,
            minWidth: 48,
            alignItems: "center",
            minHeight: 48,
            justifyContent: "center",
            paddingVertical: 8,
          }}
        >
          <AppText
            variant={
              heading
                ? index === i
                  ? narrow
                    ? "large"
                    : "h2"
                  : narrow
                    ? "body"
                    : "large"
                : index === i
                  ? "large"
                  : "body"
            }
            style={{
              textAlign: "center",
              color: i === index ? colors.text : colors.muted,
            }}
          >
            {label}
          </AppText>
          {index === i && (
            <Reveal
              style={{
                position: "absolute",
                bottom: -1,
                height: 3,
                width: 32,
                backgroundColor: colors.accent,
              }}
            />
          )}
        </Pressable>
      ))}
    </Row>
  );
}
export function Toast({ message, kind, onDismiss }: ToastProps) {
  const { colors } = useTheme();
  return (
    <Reveal accessibilityLiveRegion="polite">
      <Row
        style={{
          backgroundColor: colors.secondary,
          borderRadius: radius.large,
          paddingLeft: 16,
        }}
      >
        <AppText
          accessibilityRole={kind === "error" ? "alert" : undefined}
          style={{
            flex: 1,
            color: kind === "error" ? colors.error : colors.success,
          }}
        >
          {message}
        </AppText>
        <AppIconButton label="알림 닫기" icon="x" onPress={onDismiss} />
      </Row>
    </Reveal>
  );
}
export function BottomSheet({ visible, onClose, children }: BottomSheetProps) {
  const { colors } = useTheme();
  return (
    <AppModal
      visible={visible}
      onRequestClose={onClose}
      transparent
      animationType="fade"
    >
      <SafeAreaView
        style={{
          flex: 1,
          justifyContent: "flex-end",
          alignItems: "center",
          backgroundColor: colors.scrim,
        }}
      >
        <Pressable
          accessibilityLabel="메뉴 닫기"
          accessibilityRole="button"
          onPress={onClose}
          style={{ position: "absolute", inset: 0 }}
        />
        <Reveal
          accessibilityViewIsModal
          style={{
            width: "100%",
            maxWidth: 600,
            maxHeight: "95%",
            backgroundColor: colors.elevated,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
          }}
        >
          <ScrollView
            automaticallyAdjustKeyboardInsets
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 20, gap: 4 }}
          >
            {children}
          </ScrollView>
        </Reveal>
      </SafeAreaView>
    </AppModal>
  );
}
