import { Temporal } from "@js-temporal/polyfill";
import { localClock, shiftDay } from "../../utils/dates.ts";
import { wallTime } from "./dates.ts";
import type { Draft } from "./form";

export function adjust(form: Draft, patch: Partial<Draft>, manual: boolean) {
  const next = { ...form, ...patch };
  if (manual || (!patch.start && !patch.from)) return next;
  if (form.allDay) {
    const span = Temporal.PlainDate.from(form.start).until(form.end).days;
    return { ...next, end: shiftDay(next.start, Math.max(0, span)) };
  }
  try {
    const length =
      Date.parse(wallTime(form.end, form.to, form.zone)) -
      Date.parse(wallTime(form.start, form.from, form.zone));
    const end = localClock(
      new Date(
        Date.parse(wallTime(next.start, next.from, next.zone)) +
          (length > 0 ? length : 3600000),
      ),
      next.zone,
    );
    return { ...next, end: end.date, to: end.time };
  } catch {
    return next;
  }
}
