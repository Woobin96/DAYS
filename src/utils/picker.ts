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

export const pad = (n: number) => String(n).padStart(2, "0");

export function wheelHour(hour: number, hour12: boolean) {
  return hour12 ? (hour % 12 || 12) : hour;
}
export function clockValue(hour: number, minute: number, period?: number) {
  const h = period === undefined ? hour : hour % 12 + period * 12;
  return pad(h) + ":" + pad(minute);
}
export function snapIndex(offset: number, size: number, count: number) {
  return Math.min(count - 1, Math.max(0, Math.round(offset / size)));
}

export function allowedDay(day: string, min?: string, max?: string) {
  return validDay(day) && day >= "0001-01-01" && day <= "9999-12-31" &&
    (!min || day >= min) && (!max || day <= max);
}

export function monthCells(day: string) {
  const first = Temporal.PlainDate.from(day).with({ day: 1 });
  const leading = first.dayOfWeek % 7;
  return Array.from({ length: Math.ceil((leading + first.daysInMonth) / 7) * 7 },
    (_, index) => first.add({ days: index - leading }).toString());
}

export function yearPage(year: number) {
  return 1 + Math.floor((year - 1) / 12) * 12;
}

export function rangeError(start: string, end: string, optional = false) {
  if (!validDay(start) || (!end && !optional) || (end && !validDay(end)))
    return "날짜를 선택해 주세요.";
  return end && end < start ? "종료일은 시작일과 같거나 늦어야 해요." : "";
}

export function boundedDay(day: string, min?: string, max?: string) {
  if (min && day < min && allowedDay(min)) return min;
  if (max && day > max && allowedDay(max)) return max;
  return day;
}
