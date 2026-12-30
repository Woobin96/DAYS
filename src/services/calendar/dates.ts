import { Temporal } from "@js-temporal/polyfill";
import { shiftDay, weekOf, weekdayOf, localClock } from "../../utils/dates.ts";
import type { CalendarEvent } from "../../types/domain";
export const modes = {
  month: "월간",
  week: "주간",
  day: "일간",
  agenda: "목록",
};
export type Mode = keyof typeof modes;
export function monthDays(date: string, weekStart: 0 | 1 = 0) {
  const first = date.slice(0, 8) + "01";
  const start = weekOf(first, weekStart)[0];
  const last = Temporal.PlainDate.from(first)
    .add({ months: 1 })
    .subtract({ days: 1 })
    .toString();
  const length =
    Temporal.PlainDate.from(start).until(weekOf(last, weekStart)[6]).days + 1;
  return Array.from({ length }, (_, i) => shiftDay(start, i));
}
export function advance(date: string, mode: Mode, step: number) {
  if (mode === "day" || mode === "week")
    return shiftDay(date, step * (mode === "day" ? 1 : 7));
  return Temporal.PlainDate.from(date).add({ months: step }).toString();
}
export function wallTime(date: string, time: string, zone: string) {
  const wall = Temporal.PlainDateTime.from(date + "T" + time);
  const zoned = wall.toZonedDateTime(zone, { disambiguation: "compatible" });
  if (!zoned.toPlainDateTime().equals(wall)) throw Error("invalid wall clock");
  return zoned.toInstant().toString();
}
export function fields(event: CalendarEvent, zone = event.zone) {
  if (event.allDay)
    return {
      start: event.startsAt,
      end: shiftDay(event.endsAt, -1),
      from: "09:00",
      to: "10:00",
    };
  const start = localClock(new Date(event.startsAt), zone);
  const end = localClock(new Date(event.endsAt), zone);
  return { start: start.date, end: end.date, from: start.time, to: end.time };
}
export function weekdayColor(day: string) {
  const index = weekdayOf(day);
  return index === 6 ? "blue" : index === 0 ? "error" : "text";
}

export function isHoliday(event: CalendarEvent) {
  return (
    event.allDay &&
    /(?:#|%23)holiday@group\.v\.calendar\.google\.com$/i.test(
      event.google?.calendar ?? event.sourceId,
    )
  );
}

export function timeAxis(date: string, zone: string) {
  const day = Temporal.PlainDate.from(date).toZonedDateTime(zone);
  const start = day.epochMilliseconds;
  const end = Temporal.PlainDate.from(date).add({ days: 1 }).toZonedDateTime(zone).epochMilliseconds;
  const minutes = (end - start) / 60000;
  const hours = Array.from({ length: Math.ceil(minutes / 60) }, (_, i) =>
    day.add({ hours: i }).toPlainTime().toString({ smallestUnit: "minute" }));
  return { start, end, minutes, hours };
}
