import { useTabInset } from "@/navigation/TabLayout";
import Feather from "@expo/vector-icons/Feather";
import { Pressable } from "react-native";
import { useTheme } from "@/theme";

const size = 56;
const maxBottom = 12;
// Additional scroll travel above the navigation inset.
export const fabClearance = size + maxBottom + 16;

export function AppFab({
  label,
  onPress,
  right = 18,
  bottom = 8,
  outlined = false,
  expanded,
}: {
  label: string;
  onPress: () => void;
  right?: number;
  bottom?: 8 | typeof maxBottom;
  outlined?: boolean;
  expanded?: boolean;
}) {
  const { colors } = useTheme();
  const inset = useTabInset();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      onPress={onPress}
      style={({ pressed }) => ({
        position: "absolute",
        right,
        bottom: inset + bottom,
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.primary,
        borderWidth: outlined ? 2 : 0,
        borderColor: colors.background,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Feather name="plus" size={28} color={colors.onPrimary} />
    </Pressable>
  );
}
