import { Temporal } from "@js-temporal/polyfill";
import { validDay, weekdayOf, weekdays } from "./dates.ts";

export type PickerMode = "date" | "month" | "time";

export function initialSelection(
  mode: PickerMode,
  value: string,
  today: string,
) {
  if (mode === "time")
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : "09:00";
  const day = validDay(value) && value >= "0001-01-01" ? value : today;
  return mode === "month" ? day.slice(0, 7) + "-01" : day;
}

export function pickerLabel(value: string, time: boolean) {
  if (time) return value || "시간 선택";
  if (!validDay(value)) return "날짜 선택";
  const [year, month, day] = value.split("-").map(Number);
  return (
    year +
    "년 " +
    month +
    "월 " +
    day +
    "일 (" +
    weekdays[weekdayOf(value)] +
    ")"
  );
}

// Plain dates keep the selected civil day independent of the device's UTC offset.
export function selectMonth(day: string, year: number, month: number) {
  return Temporal.PlainDate.from(day)
    .with({ year, month }, { overflow: "constrain" })
    .toString();
}
