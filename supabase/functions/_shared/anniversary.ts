import { Temporal } from "@js-temporal/polyfill";

type Anchor = {
  target_date: string;
  leap_day_policy?: "feb28" | "mar01";
  category?: string;
  calculation_type?: "down" | "elapsed" | "inclusive";
  auto_days?: boolean;
  annual?: boolean;
};

const date = Temporal.PlainDate.from;
export const isAnniversary = (category?: string) =>
  category === "연애" || category === "결혼기념일" || category === "기념일";

export function distance(start: string, end: string) {
  return date(start).until(date(end)).days;
}

export function yearDate(d: Anchor, year: number) {
  const anchor = date(d.target_date);
  const day = anchor.with({ year });
  return (
    day.day !== anchor.day && d.leap_day_policy === "mar01"
      ? day.add({ days: 1 })
      : day
  ).toString();
}

export function* hundreds(
  start: string,
  from: string,
  to: string,
  offset: number,
  neighbors = false,
) {
  const first = Math.max(
    1,
    Math.floor((distance(start, from) + offset) / 100) - (neighbors ? 4 : 0),
  );
  const last =
    Math.ceil((distance(start, to) + offset) / 100) + (neighbors ? 5 : 0);
  for (let i = first; i <= last; i++) yield i * 100;
}

// Select just the notification milestones. The card also displays short and custom milestones.
export function anniversaries(
  d: Anchor,
  from: string,
  to: string,
  repeating: boolean,
) {
  const days = new Map<string, string>();
  const anchor = date(d.target_date);
  const birthday = d.category === "생일";
  const anniversary =
    !birthday &&
    (isAnniversary(d.category) ||
      (d.calculation_type !== "down" && d.auto_days && d.annual));
  const add = (day: string, label: string) => {
    if (day >= from && day < to) days.set(day, label);
  };
  add(d.target_date, birthday ? "생일" : anniversary ? "기념일" : "D-Day");
  if (!repeating || (!birthday && !anniversary)) return days;
  if (anniversary) {
    const offset = d.calculation_type === "inclusive" ? 1 : 0;
    for (const n of hundreds(d.target_date, from, to, offset)) {
      add(anchor.add({ days: n - offset }).toString(), n + "일 기념일");
    }
  }
  // A yearly anniversary wins a same-day collision with a day count.
  for (
    let year = Math.max(anchor.year + 1, date(from).year);
    year <= date(to).year;
    year++
  ) {
    add(yearDate(d, year), birthday ? "생일" : year - anchor.year + "주년");
  }
  return days;
}
