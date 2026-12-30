import { Temporal } from "@js-temporal/polyfill";
import { occurs } from "../../../supabase/functions/_shared/occurs.ts";
import { eventDays } from "../dashboard.ts";
import { shiftDay } from "../../utils/dates.ts";
import { fields, wallTime } from "./dates.ts";
import { readRule } from "./form.ts";
import type { CalendarEvent, EventCategory } from "../../types/domain";
import type { Occurrence, Series } from "./types";

export function expand(
  items: Series[],
  categories: EventCategory[],
  from: string,
  to: string,
  zone: string,
): Occurrence[] {
  const rows: Occurrence[] = [];
  const zones = new Set<string>();
  for (const master of items) {
    if (!master?.id || typeof master.title !== "string" ||
        typeof master.startsAt !== "string" || typeof master.endsAt !== "string" ||
        !eventDays(master, zone)) {
      if (typeof __DEV__ !== "undefined" && __DEV__) console.warn("Calendar: invalid event or interval");
      continue;
    }
    try {
      if (!zones.has(master.zone)) {
        Intl.DateTimeFormat("en", { timeZone: master.zone });
        zones.add(master.zone);
      }
    } catch {
      if (typeof __DEV__ !== "undefined" && __DEV__) console.warn("Calendar: invalid event time zone");
      continue;
    }
    const category = categories.find((c) => c.id === master.categoryId);
    function include(
      item: CalendarEvent,
      day: string,
      override = false,
      ordinal?: number,
    ) {
      const span = eventDays(item, zone);
      if (!span || span.first >= to || span.last < from) return;
      rows.push({
        ...item,
        id: master.rule ? master.id + "@" + day : master.id,
        master,
        originalDay: day,
        override,
        ordinal,
        sourceName: "DAYS",
        categoryName: category?.name ?? "미분류",
        color: item.color ?? category?.color ?? "muted",
      });
    }
    if (!master.rule) {
      include(master, fields(master).start);
      continue;
    }
    const { start, from: clock } = fields(master);
    const rule = readRule(master.rule, master.zone);
    const pattern = {
      kind: rule.freq === "WORK" ? "weekday" : rule.freq.toLowerCase(),
      interval: Number(rule.interval),
      count: rule.ending === "횟수" ? Number(rule.count) : null,
      until: rule.until || null,
      days: [],
    };
    const replaced = new Set<string>();
    for (const ex of master.exceptions ?? []) {
      if (!ex?.day) continue;
      replaced.add(ex.day);
      if (ex.value && (!master.cutoff || ex.day < master.cutoff))
        include(ex.value, ex.day, true);
    }
    const duration = Date.parse(master.endsAt) - Date.parse(master.startsAt);
    const first = shiftDay(from, -Math.ceil(duration / 86400000) - 2),
      last = shiftDay(to, 2);
    for (
      let day = start > first ? start : first;
      day.length === 10 &&
      day < last &&
      (!master.cutoff || day < master.cutoff);
      day = shiftDay(day, 1)
    ) {
      if (replaced.has(day) || !occurs(start, pattern, day)) continue;
      if (
        (rule.freq === "MONTHLY" || rule.freq === "YEARLY") &&
        day.slice(-2) !== start.slice(-2)
      )
        continue;
      let begins = day;
      if (!master.allDay) {
        try {
          begins = wallTime(day, clock, master.zone);
        } catch {
          continue;
        }
      }
      const ends = master.allDay
        ? shiftDay(day, duration / 86400000)
        : new Date(Date.parse(begins) + duration).toISOString();
      const delta = Temporal.PlainDate.from(start).until(day, {
        largestUnit:
          rule.freq === "YEARLY"
            ? "year"
            : rule.freq === "MONTHLY"
              ? "month"
              : "day",
      });
      const index =
        rule.freq === "YEARLY"
          ? delta.years
          : rule.freq === "MONTHLY"
            ? delta.months
            : rule.freq === "WEEKLY"
              ? delta.days / 7
              : delta.days;
      const wd = Temporal.PlainDate.from(start).dayOfWeek - 1;
      const ordinal =
        rule.freq === "WORK"
          ? Math.floor((delta.days + wd) / 7 / pattern.interval) * 5 +
            ((delta.days + wd) % 7) -
            wd +
            1
          : index / pattern.interval + 1;
      include(
        { ...master, startsAt: begins, endsAt: ends },
        day,
        false,
        ordinal,
      );
    }
  }
  return rows;
}
