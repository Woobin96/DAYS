import { Pressable, View } from "react-native";
import { AppSkeleton, AppText, Row } from "@/components";
import { useTheme } from "@/theme";
import type { summaryValues } from "./presentation";

export function TodaySummary({
  values,
  actions,
}: {
  values: ReturnType<typeof summaryValues>;
  actions: [() => void, () => void, () => void];
}) {
  const { colors } = useTheme();
  return (
    <Row
      style={{
        gap: 0,
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderColor: colors.border,
      }}
    >
      {["오늘 일정", "남은 할 일", "루틴 달성"].map((label, i) => {
        const value = values[i];
        const numeric = typeof value === "number" || value?.endsWith("+");
        const unit = numeric ? (i === 2 ? "%" : "개") : "";
        return (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={label + " " + (value ?? "불러오는 중") + unit}
            accessibilityState={{ busy: value === undefined }}
            onPress={actions[i]}
            style={({ pressed }) => ({
              flex: 1,
              minWidth: 0,
              minHeight: 56,
              alignItems: "center",
              justifyContent: "center",
              gap: 2,
              opacity: pressed ? 0.68 : 1,
            })}
          >
            <View
              style={{
                minHeight: 30,
                justifyContent: "center",
                alignItems: "center",
                width: "100%",
              }}
            >
              {value === undefined ? (
                <View style={{ width: "50%" }}>
                  <AppSkeleton />
                </View>
              ) : (
                <AppText
                  variant={numeric ? "h2" : "label"}
                  style={{
                    textAlign: "center",
                    color: numeric ? colors.text : colors.muted,
                  }}
                >
                  {value}
                  {!!unit && (
                    <AppText variant="label" style={{ color: colors.primary }}>
                      {" "}
                      {unit}
                    </AppText>
                  )}
                </AppText>
              )}
            </View>
            <AppText
              variant="caption"
              style={{ textAlign: "center", color: colors.muted }}
            >
              {label}
            </AppText>
          </Pressable>
        );
      })}
    </Row>
  );
}
