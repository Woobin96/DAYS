import { useTabInset } from "@/navigation/TabLayout";
import { fabClearance } from "./AppFab";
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
          lineHeight: Math.ceil(fontSize * 1.42),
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
  floating,
}: {
  children: ReactNode;
  full?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  floating?: ReactNode;
}) {
  const inset = useTabInset();
  const { colors } = useTheme();
  return (
    <SafeAreaView
      edges={
        full ? ["top", "left", "right", "bottom"] : ["top", "left", "right"]
      }
      style={{ flex: 1, backgroundColor: colors.background }}
    >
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
            maxWidth: 620,
            alignSelf: "center",
            padding: 24,
            paddingBottom: full ? 48 : inset + (floating ? fabClearance : 24),
            gap: 24,
            flexGrow: 1,
          }}
        >
          {children}
        </View>
      </ScrollView>
      {floating && (
        <View
          pointerEvents="box-none"
          style={{
            position: "absolute",
            bottom: 0,
            height: inset + fabClearance,
            width: "100%",
            maxWidth: 620,
            alignSelf: "center",
          }}
        >
          {floating}
        </View>
      )}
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
  return (
    <Row style={{ minHeight: 48 }}>
      <AppText
        accessibilityRole="header"
        variant="h1"
        style={{ flex: 1, letterSpacing: -1 }}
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
export function AppButton({ label, onPress }: Action) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={!onPress}
      accessibilityState={{ disabled: !onPress }}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 52,
        padding: 12,
        justifyContent: "center",
        alignItems: "center",
        borderRadius: radius.large,
        backgroundColor: onPress ? colors.primary : colors.secondary,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <AppText
        variant="large"
        style={{ color: onPress ? colors.onPrimary : colors.muted }}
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
      style={{
        width: 48,
        height: 48,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Feather
        name={icon}
        size={22}
        color={onPress ? colors.primary : colors.muted}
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
      style={{
        flexGrow: 1,
        minHeight: 48,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: 12,
        borderRadius: radius.medium,
        backgroundColor: selected ? colors.primary : colors.secondary,
      }}
    >
      <AppText style={{ color: selected ? colors.onPrimary : colors.text }}>
        {label}
      </AppText>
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
  return (
    <TextInput
      placeholderTextColor={colors.muted}
      {...props}
      style={[
        {
          minHeight: 48,
          padding: 12,
          fontSize: 16,
          fontFamily: fonts ? "Regular" : undefined,
          color: colors.text,
          backgroundColor: colors.secondary,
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
        height: 20,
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
    <Row style={{ minHeight: 48 }}>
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
      <AppCard>
        <EmptyState icon={icon} message={message} />
      </AppCard>
    </View>
  );
}
