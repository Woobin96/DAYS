import { View, useWindowDimensions } from "react-native";
import { useState, useEffect } from "react";
import { dateLayout, weekdays } from "@/utils/dates";
import brand from "@/constants/brand.json";
import { useTheme } from "@/theme";
import { AppText, AppIconButton, Row } from "./index";
export function Dates({
  monthly = false,
  selectedDate,
}: {
  monthly?: boolean;
  selectedDate?: string;
}) {
  const { colors } = useTheme();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const { year, month, day, weekday, week, grid } = selectedDate
    ? dateLayout(new Date(selectedDate + "T00:00:00Z"), "UTC")
    : dateLayout(now, brand.zone);
  const { width } = useWindowDimensions();
  const cell = Math.max(36, Math.floor(Math.min(width - 48, 572) / 7));
  return (
    <View style={{ gap: 16 }}>
      {monthly ? (
        <Row style={{ justifyContent: "space-between" }}>
          <AppIconButton icon="chevron-left" label="이전 월" />
          <AppText variant="h3" style={{ flex: 1, textAlign: "center" }}>
            {year}년 {month}월
          </AppText>
          <AppIconButton icon="chevron-right" label="다음 월" />
        </Row>
      ) : (
        <AppText variant="h1">
          {month}월 {day}일{" "}
          <AppText variant="h2" style={{ color: colors.muted }}>
            {weekdays[weekday]}요일
          </AppText>
        </AppText>
      )}
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "flex-start",
          rowGap: 8,
        }}
      >
        {[...weekdays, ...(monthly ? grid : week)].map((value, i) => {
          const selected = value === day;
          return (
            <View
              key={i}
              style={{
                width: "14.2857%",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <View
                style={{
                  width: Math.min(cell, 40),
                  minHeight: i < 7 ? 20 : 40,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 14,
                  backgroundColor: selected
                    ? colors.primary
                    : colors.background,
                }}
              >
                <AppText
                  variant={i < 7 ? "caption" : "large"}
                  maxFontSizeMultiplier={Math.min(1.7, cell / 23)}
                  style={{
                    color: selected
                      ? colors.onPrimary
                      : i < 7
                        ? colors.muted
                        : colors.text,
                  }}
                >
                  {value}
                </AppText>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}
