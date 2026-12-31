import { useState } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { Temporal } from "@js-temporal/polyfill";
import { AppIconButton, AppText, Row } from "@/components";
import { useTheme } from "@/theme";
import { weekdayColor } from "@/services/calendar/dates";
import { weekdays } from "@/utils/dates";
import {
  allowedDay, boundedDay, monthCells, pickerLabel, selectMonth, yearPage,
} from "@/utils/picker";

type Props = {
  day: string;
  today: string;
  select: (day: string) => void;
  min?: string;
  max?: string;
  range?: readonly [string, string];
  monthOnly?: boolean;
};

function Tile({ label, active, disabled, onPress }: {
  label: string;
  active: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minWidth: 0, flex: 1, borderRadius: 14, minHeight: 48,
        justifyContent: "center", alignItems: "center",
        backgroundColor: active ? colors.primary : colors.secondary,
        opacity: disabled ? 0.4 : pressed ? 0.72 : 1,
      })}
    >
      <AppText variant="large" style={{ color: active ? colors.onPrimary : colors.text }}>
        {label}
      </AppText>
    </Pressable>
  );
}

type Panel = "days" | "years" | "months";

function DaysYearMonthPicker({ year, month, years, page, choose, min, max }: {
  year: number;
  month: number;
  years: boolean;
  page: number;
  choose: (n: number) => void;
  min?: string;
  max?: string;
}) {
  const { width, fontScale } = useWindowDimensions();
  const columns = width / fontScale < 370 ? 3 : 4;
  return (
    <View style={{ gap: 8 }}>
      {Array.from({ length: 12 / columns }, (_, row) => (
        <Row key={row} style={{ gap: 8 }}>
          {Array.from({ length: columns }, (_, col) => {
            const n = (years ? page : 1) + row * columns + col;
            const prefix = years ? String(n).padStart(4, "0") :
              String(year).padStart(4, "0") + "-" + String(n).padStart(2, "0");
            return (
              <Tile key={n} label={n > 9999 ? "" : n + (years ? "년" : "월")}
                active={n === (years ? year : month)}
                disabled={n > 9999 || (!!min && prefix < min.slice(0, prefix.length)) ||
                  (!!max && prefix > max.slice(0, prefix.length))}
                onPress={() => choose(n)}
              />
            );
          })}
        </Row>
      ))}
    </View>
  );
}

export function DaysDatePicker({ day, select, today, range, min, max, monthOnly }: Props) {
  const { colors } = useTheme();
  const [panel, show] = useState<Panel>(monthOnly ? "months" : "days");
  const d = Temporal.PlainDate.from(day);
  const [page, setPage] = useState(() => yearPage(d.year));
  const years = panel === "years";
  const days = panel === "days";
  const month = day.slice(0, 7);
  function move(delta: number) {
    if (years) { setPage(page + delta * 12); return; }
    const next = days ? d.add({ months: delta }) : d.add({ years: delta });
    select(boundedDay(next.toString(), min, max));
  }
  function arrow(delta: number) {
    const prev = delta < 0;
    const first = min || "0001-01-01";
    const last = max || "9999-12-31";
    const yearMin = Number(first.slice(0, 4));
    const yearMax = Number(last.slice(0, 4));
    const disabled = years ? (prev ? page <= yearMin : page + 12 > yearMax)
      : days ? (prev ? month <= first.slice(0, 7) : month >= last.slice(0, 7))
      : prev ? d.year <= yearMin : d.year >= yearMax;
    return (
      <AppIconButton
        icon={prev ? "chevron-left" : "chevron-right"}
        label={(prev ? "이전 " : "다음 ") + (years ? "12년" : days ? "달" : "해")}
        onPress={disabled ? undefined : () => move(delta)}
      />
    );
  }
  return (
    <View style={{ gap: 8 }}>
      <Row style={{ gap: 4 }}>
        {arrow(-1)}
        {years ? (
          <Tile label={page + " – " + Math.min(page + 11, 9999)} active={false}
            onPress={() => show(monthOnly ? "months" : "days")} />
        ) : (
          <>
            <Tile label={d.year + "년"} active={false}
              onPress={() => { setPage(yearPage(d.year)); show("years"); }} />
            <Tile label={d.month + "월"} active={!days}
              onPress={() => show(!days && !monthOnly ? "days" : "months")} />
          </>
        )}
        {arrow(1)}
      </Row>
      {days ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {weekdays.map((w, i) => (
            <AppText key={w} variant="caption" style={{
              width: "14.2857%", textAlign: "center", paddingVertical: 6,
              color: i === 0 ? colors.error : i === 6 ? colors.blue : colors.muted,
            }}>{w}</AppText>
          ))}
          {monthCells(day).map((s) => {
            const valid = allowedDay(s);
            const disabled = !allowedDay(s, min, max);
            const active = day === s;
            const inside = range && s >= range[0] && s <= range[1];
            const edge = active || range?.includes(s);
            return (
              <Pressable
                key={s}
                disabled={disabled}
                accessible={valid}
                accessibilityLabel={valid ? pickerLabel(s, false) + (s === today ? " 오늘" : "") : ""}
                accessibilityRole="button"
                accessibilityState={{ selected: !!edge, disabled }}
                onPress={() => select(s)}
                style={({ pressed }) => ({
                  width: "14.2857%", minHeight: 48, justifyContent: "center",
                  opacity: disabled ? 0.32 : pressed ? 0.65 : 1,
                })}
              >
                <View style={{
                  backgroundColor: inside ? colors.primary + "18" : "transparent",
                  borderTopLeftRadius: range?.[0] === s ? 18 : 0,
                  borderBottomLeftRadius: range?.[0] === s ? 18 : 0,
                  borderTopRightRadius: range?.[1] === s ? 18 : 0,
                  borderBottomRightRadius: range?.[1] === s ? 18 : 0,
                }}>
                  <View style={{
                    alignSelf: "center", alignItems: "center", justifyContent: "center",
                    width: "100%", maxWidth: 40, minHeight: 40, borderRadius: 20,
                    borderWidth: 1, borderColor: s === today || edge ? colors.primary : "transparent",
                    backgroundColor: active ? colors.primary : "transparent",
                  }}>
                    <AppText maxFontSizeMultiplier={1.4} style={{
                      color: active ? colors.onPrimary : !s.startsWith(month) ? colors.muted :
                        colors[weekdayColor(s)],
                    }}>{valid ? Number(s.slice(-2)) : ""}</AppText>
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <DaysYearMonthPicker
          year={d.year} month={d.month} years={years} page={page} min={min} max={max}
          choose={(n) => {
            select(boundedDay(selectMonth(day, years ? n : d.year, years ? d.month : n), min, max));
            show(years || monthOnly ? "months" : "days");
          }}
        />
      )}
      <Pressable
        accessibilityRole="button"
        disabled={!allowedDay(today, min, max)}
        onPress={() => {
          select(monthOnly ? today.slice(0, 7) + "-01" : today);
          show(monthOnly ? "months" : "days");
        }}
        style={{ minHeight: 48, justifyContent: "center", alignItems: "center" }}
      >
        <AppText variant="large" style={{
          color: allowedDay(today, min, max) ? colors.primary : colors.disabled,
        }}>{monthOnly ? "이번 달" : "오늘"}</AppText>
      </Pressable>
    </View>
  );
}
