import { shiftDay, weekdayOf, weekOf } from "../../utils/dates.ts";
import type { Accent } from "../../types/domain";

export const categories = [
  "건강",
  "운동",
  "공부",
  "업무",
  "생활",
  "마음 관리",
  "자기계발",
  "기타",
];
export const icons = [
  "💧",
  "🌱",
  "🏃",
  "📚",
  "🧘",
  "✏️",
  "💪",
  "☀️",
  "🎯",
  "🍎",
  "🌙",
  "💛",
];
export const schedules = {
  매일: [0, 1, 2, 3, 4, 5, 6],
  평일: [1, 2, 3, 4, 5],
  주말: [0, 6],
};
export type Period = {
  effective: string;
  start_day: string;
  end_day: string | null;
  goal: number;
  days: number[];
  slot: string | null;
  paused: boolean;
};
type Log = { day: string; mine: boolean; amount: number; revision: number };
export type Routine = {
  id: string;
  owner_id: string;
  pair_id: string | null;
  title: string;
  category: string;
  icon: string;
  color: Accent;
  note: string;
  revision: number;
  remind: boolean;
  archived_on: string | null;
  periods: Period[];
  logs: Log[];
};
export type Indexed = Routine & {
  byDay: Map<string, { mine?: Log; partner?: Log }>;
};
export function indexRoutine(r: Routine): Indexed {
  const byDay: Indexed["byDay"] = new Map();
  for (const l of r.logs) {
    const pair = byDay.get(l.day) ?? {};
    const side = l.mine ? "mine" : "partner";
    const previous = pair[side];
    if (!previous || l.revision >= previous.revision) pair[side] = l;
    byDay.set(l.day, pair);
  }
  return { ...r, byDay };
}
export function schedule(r: Routine, day: string) {
  const rule = r.periods.find((s) => s.effective <= day);
  if (
    !rule ||
    rule.paused ||
    rule.start_day > day ||
    (rule.end_day && day > rule.end_day) ||
    !rule.days.includes(weekdayOf(day))
  )
    return;
  return rule;
}
export function record(r: Indexed, day: string) {
  const s = schedule(r, day);
  if (!s) return;
  const logs = r.byDay.get(day);
  const mine = logs?.mine?.amount ?? 0,
    partner = logs?.partner?.amount ?? 0;
  const done = mine >= s.goal && (!r.pair_id || partner >= s.goal);
  return {
    r,
    s,
    mine,
    partner,
    done,
    expected: logs?.mine?.revision ?? 0,
    fraction: r.pair_id ? (mine + partner) / (2 * s.goal) : mine / s.goal,
  };
}
export type RecordRow = NonNullable<ReturnType<typeof record>>;
export function summary(list: Indexed[], day: string) {
  const rows = list
    .flatMap((r) => record(r, day) ?? [])
    .sort((a, b) => (a.s.slot ?? "24").localeCompare(b.s.slot ?? "24"));
  const done = rows.filter((x) => x.done).length,
    total = rows.length;
  const fraction = rows.reduce((sum, x) => sum + x.fraction, 0);
  const percent =
    done === total && total
      ? 100
      : fraction
        ? Math.min(99, Math.max(1, Math.round((fraction * 100) / total)))
        : 0;
  return { rows, total, done, percent };
}
// Count scheduled weekdays in each effective period, including the last date.
// No day-by-day scan for long-running habits or years spent on pause.
export function opportunities(r: Routine, first: string, last: string) {
  let count = 0;
  for (let i = 0; i < r.periods.length; i++) {
    const s = r.periods[i];
    if (s.paused) continue;
    const left = [first, s.effective, s.start_day].sort().at(-1)!;
    const right = [
      last,
      s.end_day ?? last,
      i ? shiftDay(r.periods[i - 1].effective, -1) : last,
    ].sort()[0];
    if (right < left) continue;
    const span = (Date.parse(right) - Date.parse(left)) / 86400000 + 1;
    const start = weekdayOf(left);
    count +=
      Math.floor(span / 7) * s.days.length +
      s.days.filter((d) => (d - start + 7) % 7 < span % 7).length;
  }
  return count;
}
export function stats(r: Indexed, today: string) {
  const first = r.periods.at(-1)!.effective;
  const completed = [...r.byDay.keys()]
    .filter((day) => day <= today && record(r, day)?.done)
    .sort();
  let run = 0,
    best = 0,
    prior = "";
  for (const day of completed) {
    run = prior && opportunities(r, prior, day) === 2 ? run + 1 : 1;
    best = Math.max(best, run);
    prior = day;
  }
  if (
    prior &&
    prior < today &&
    opportunities(r, prior, shiftDay(today, -1)) > 1
  )
    run = 0;
  function rate(start: string) {
    const total = opportunities(r, start, today);
    const done = completed.filter((day) => day >= start).length;
    return total ? Math.floor((done * 100) / total) : null;
  }
  return {
    current: run,
    best,
    total: completed.length,
    week: rate(weekOf(today)[0]),
    month: rate(today.slice(0, 8) + "01"),
    first,
  };
}
export function celebration(streak: number, first: boolean, all: boolean) {
  return [
    first ? "첫 루틴 달성" : null,
    [7, 14, 30, 100].includes(streak) ? streak + "회 연속 달성" : null,
    all ? "오늘의 루틴 모두 완료" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
export function widgetData(list: Indexed[], today: string) {
  const personal = list.filter((r) => !r.pair_id && !r.archived_on);
  const active = personal.filter((r) => !r.periods[0].paused);
  const { done, total, percent, rows } = summary(active, today);
  return {
    today,
    done,
    total,
    percent,
    streak: Math.max(0, ...personal.map((r) => stats(r, today).current)),
    items: rows
      .slice(0, 7)
      .map((x) => ({
        title: x.r.title.slice(0, 40),
        done: x.done,
        amount: x.mine,
        goal: x.s.goal,
      })),
    week: weekOf(today).map((d) => {
      const s = summary(personal, d);
      return d > today || !s.total ? -1 : s.percent;
    }),
  };
}
