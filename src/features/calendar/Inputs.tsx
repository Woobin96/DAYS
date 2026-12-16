import { Pressable, View } from "react-native";
import Feather from "@expo/vector-icons/Feather";
import { AppText, AppTextInput, AppChip, Row } from "@/components";
import type { Accent } from "@/types/domain";
import { useTheme } from "@/theme";
export const accents: Record<Accent, string> = {
  primary: "주황",
  blue: "파랑",
  success: "초록",
  error: "빨강",
  purple: "보라",
  warning: "노랑",
  muted: "회색",
};
export function Colors({
  value,
  select,
}: {
  value?: Accent;
  select: (v: Accent) => void;
}) {
  const { colors } = useTheme();
  return (
    <Row style={{ gap: 0, flexWrap: "wrap" }}>
      {(Object.keys(accents) as Accent[]).map((key) => (
        <Pressable
          key={key}
          accessibilityRole="radio"
          accessibilityState={{ checked: key === value }}
          accessibilityLabel={accents[key]}
          onPress={() => select(key)}
          style={{
            minWidth: 48,
            minHeight: 48,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View
            style={{
              backgroundColor: colors[key],
              borderRadius: 16,
              width: 32,
              height: 32,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {key === value && (
              <Feather name="check" size={18} color={colors.onPrimary} />
            )}
          </View>
        </Pressable>
      ))}
    </Row>
  );
}
export function Field({
  label,
  value,
  update,
  placeholder,
  multiline = false,
  maxLength,
}: {
  label: string;
  value: string;
  update: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  maxLength?: number;
}) {
  return (
    <View style={{ gap: 4, minWidth: 0, flexGrow: 1, flexShrink: 1 }}>
      <AppText>{label}</AppText>
      <AppTextInput
        accessibilityLabel={label}
        placeholder={placeholder}
        value={value}
        autoCapitalize="none"
        onChangeText={update}
        multiline={multiline}
        maxLength={maxLength}
      />
    </View>
  );
}
export function Choices({
  items,
  value,
  select,
}: {
  items: Record<string, string>;
  value: string;
  select: (key: string) => void;
}) {
  return (
    <Row style={{ flexWrap: "wrap", gap: 8 }}>
      {Object.entries(items).map(([key, label]) => (
        <AppChip
          key={key}
          selected={key === value}
          label={label}
          onPress={() => select(key)}
        />
      ))}
    </Row>
  );
}
