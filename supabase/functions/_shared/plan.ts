import { Temporal } from "@js-temporal/polyfill";
import { occurs } from "./occurs.ts";
export const defaults = {
  enabled: false,
  calendar: true,
  dday: true,
  task: true,
  sound: true,
  vibration: true,
  badge: true,
  repeating: true,
  timed_minutes: 10,
  google: true,
  default_clock: "09:00",
  quiet: false,
  starts: "22:00",
  ends: "07:00",
  zone: "Asia/Seoul",
};
export type Preferences = typeof defaults & { changed?: string };
export type Kind = "calendar" | "dday" | "task" | "google";
export type Rule = {
  kind: Kind;
  source: string;
  calendar_id: string;
  offsets: number[];
  clock: string;
  custom_day: string | null;
  annual: boolean;
  changed?: string;
};
export type Notice = Pick<Rule, "kind" | "source" | "calendar_id"> & {
  day: string;
  title: string;
  detail: string;
  scheduled_at: string;
};
const date = Temporal.PlainDate.from;
const zoned = (ms: number, zone: string) =>
  Temporal.Instant.fromEpochMilliseconds(ms).toZonedDateTimeISO(zone);
function wall(day: string, clock: string, zone: string) {
  return date(day).toZonedDateTime({ timeZone: zone, plainTime: clock })
    .epochMilliseconds;
}
export function quiet(p: Preferences, clock: string) {
  const a = p.starts.slice(0, 5),
    b = p.ends.slice(0, 5);
  return p.quiet && (a < b ? clock >= a && clock < b : clock >= a || clock < b);
}
// Inputs are returned by days_notice_sources, never from the push request body.
export type Source = Rule & { item: any };
export function plan(rows: Source[], p: Preferences, from: number, to: number) {
  const out = new Map<string, Notice>();
  if (!p.enabled) return [];
  for (const r of rows) {
    const { kind, source, calendar_id, item: m } = r;
    if (
      !m ||
      (kind === "google" && p.google === false) ||
      !p[kind === "google" ? "calendar" : kind] ||
      (p.repeating === false &&
        (m.recurrence_rule ||
          m.recurringEventId ||
          (kind === "dday" && (m.annual || r.annual)))) ||
      m.cancelled ||
      m.status === "cancelled" ||
      m.completed_at
    )
      continue;
    const zone =
      kind === "dday" ? p.zone : m.timezone || m.start?.timeZone || p.zone;
    const label = {
      dday: "D-Day",
      calendar: "Calendar",
      google: "Google Calendar",
      task: "Task",
    }[kind];
    function emit(ms: number, day: string, item = m) {
      if (
        !Number.isFinite(ms) ||
        ms < from ||
        ms >= to ||
        ms < Date.parse(r.changed || "") ||
        ms < Date.parse(p.changed || "") ||
        item.cancelled ||
        item.completed_at
      )
        return;
      const time = zoned(ms, p.zone).toPlainTime().toString().slice(0, 5);
      if (quiet(p, time)) return;
      const scheduled_at = new Date(ms).toISOString();
      out.set(JSON.stringify([kind, source, calendar_id, scheduled_at]), {
        kind,
        source,
        calendar_id,
        day,
        scheduled_at,
        title: item.title || item.summary || "(제목 없음)",
        detail: [
          label,
          ["urgent", "high"].includes(item.priority) ? "중요" : "",
          day,
        ]
          .filter(Boolean)
          .join(" · "),
      });
    }
    if (r.custom_day)
      emit(
        wall(r.custom_day, r.clock, p.zone),
        m.due_date || m.target_date || r.custom_day,
      );
    for (const offset of r.offsets) {
      const delta = offset * 60000;
      const first = zoned(from + delta, zone)
          .toPlainDate()
          .subtract({ days: 1 }),
        last = zoned(to + delta, zone)
          .toPlainDate()
          .add({ days: 1 });
      if (kind === "dday") {
        const anchor = date(m.target_date);
        for (let year = first.year; year <= last.year; year++) {
          if (
            year < anchor.year ||
            (!(r.annual || m.annual) && year !== anchor.year)
          )
            continue;
          let target = anchor.with({ year });
          if (target.day !== anchor.day && m.leap_day_policy === "mar01")
            target = target.add({ days: 1 });
          emit(
            wall(
              target.subtract({ days: offset / 1440 }).toString(),
              r.clock,
              zone,
            ),
            target.toString(),
          );
        }
        continue;
      }
      if (kind === "google") {
        const ms = m.start.date
          ? wall(m.start.date, r.clock, p.zone)
          : Date.parse(m.start.dateTime);
        if (!Number.isFinite(ms)) continue;
        emit(
          ms - delta,
          m.start.date || zoned(ms, p.zone).toPlainDate().toString(),
        );
        continue;
      }
      const task = kind === "task";
      function schedule(v: any, day: string) {
        const ms = task
          ? wall(
              v.due_date,
              v.due_time || r.clock,
              v.due_time ? v.timezone || zone : p.zone,
            )
          : v.all_day
            ? wall(v.start_date, r.clock, p.zone)
            : Date.parse(v.start_at);
        emit(ms - delta, day, v);
      }
      if (task && !m.due_date) continue;
      const start = task
        ? m.due_date
        : m.start_date ||
          zoned(Date.parse(m.start_at), zone).toPlainDate().toString();
      if (!m.recurrence_rule) {
        schedule(m, start);
        continue;
      }
      const replaced = new Set<string>();
      for (const ex of m.exceptions || []) {
        const day = ex.original_day || ex.original_date;
        replaced.add(day);
        if (!ex.cancelled && (!m.cutoff || day < m.cutoff))
          schedule(ex, task ? ex.due_date : day);
      }
      const fields = task
        ? {}
        : Object.fromEntries(
            m.recurrence_rule.split(";").map((s: string) => s.split("=")),
          );
      const rule = task
        ? m.recurrence_rule
        : {
            kind: fields.BYDAY ? "weekday" : fields.FREQ.toLowerCase(),
            interval: Number(fields.INTERVAL || 1),
            count: Number(fields.COUNT) || null,
            days: [],
            until:
              fields.UNTIL?.length === 8
                ? fields.UNTIL.replace(/(....)(..)(..)/, "$1-$2-$3")
                : null,
          };
      for (
        let d = first;
        Temporal.PlainDate.compare(d, last) <= 0;
        d = d.add({ days: 1 })
      ) {
        const day = d.toString();
        if (
          (m.cutoff && day >= m.cutoff) ||
          replaced.has(day) ||
          !occurs(start, rule, day)
        )
          continue;
        if (
          !task &&
          ((rule.kind === "monthly" && date(start).day !== d.day) ||
            (rule.kind === "yearly" && date(start).day !== d.day))
        )
          continue;
        const clock = task
          ? m.due_time || r.clock
          : m.all_day
            ? r.clock
            : zoned(Date.parse(m.start_at), zone).toPlainTime().toString();
        const ms = wall(
          day,
          clock,
          (task ? !m.due_time : m.all_day) ? p.zone : zone,
        );
        if (
          fields.UNTIL?.endsWith("Z") &&
          ms >
            Date.parse(
              fields.UNTIL.replace(
                /(....)(..)(..)T(..)(..)(..)Z/,
                "$1-$2-$3T$4:$5:$6Z",
              ),
            )
        )
          continue;
        emit(ms - delta, day);
      }
    }
  }
  return [...out.values()].sort((a, b) =>
    a.scheduled_at.localeCompare(b.scheduled_at),
  );
}
export const channel = (p: Preferences) =>
  "days-" + Number(p.sound) + Number(p.vibration) + Number(p.badge);
