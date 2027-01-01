import Feather from "@expo/vector-icons/Feather";
import { Pressable, View } from "react-native";
import { brandColors } from "@/theme/tokens";
export function AddAction({
  label,
  onPress,
  expanded,
}: {
  label: string;
  onPress: () => void;
  expanded?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded }}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        opacity: pressed ? 0.72 : 1,
        alignItems: "center",
        justifyContent: "center",
      })}
    >
      <View
        style={{
          backgroundColor: brandColors.accent,
          borderRadius: 12,
          width: 36,
          height: 36,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Feather
          name="plus"
          size={23}
          allowFontScaling={false}
          color={brandColors.midnight}
        />
      </View>
    </Pressable>
  );
}
