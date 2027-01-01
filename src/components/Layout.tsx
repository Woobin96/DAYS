import { pageMetrics } from "@/theme/layout";
import { View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type ReactNode } from "react";
import { useTheme } from "@/theme";

export function usePage() {
  const { width, fontScale } = useWindowDimensions(),
    safe = useSafeAreaInsets();
  return pageMetrics(width, fontScale, safe);
}
export function Columns({
  main,
  aside,
}: {
  main: ReactNode;
  aside: ReactNode;
}) {
  const { wide } = usePage();
  const { colors } = useTheme();
  return (
    <View
      style={{ flexDirection: wide ? "row" : "column", gap: wide ? 32 : 20 }}
    >
      <View style={{ flex: wide ? 1.15 : undefined, minWidth: 0, gap: 20 }}>
        {main}
      </View>
      <View
        style={
          wide
            ? {
                flex: 1,
                minWidth: 0,
                gap: 20,
                paddingLeft: 32,
                borderLeftWidth: 1,
                borderColor: colors.border,
              }
            : { gap: 20 }
        }
      >
        {aside}
      </View>
    </View>
  );
}
