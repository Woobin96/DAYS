import { Temporal } from "@js-temporal/polyfill";
type Rule = {
  kind: string;
  days: number[];
  interval: number;
  until: string | null;
  count: number | null;
};
const date = Temporal.PlainDate.from;
function weekdays(r: Rule) {
  return r.kind === "weekday"
    ? [1, 2, 3, 4, 5]
    : r.kind === "weekend"
      ? [0, 6]
      : r.days;
}
// Count from the original anchor even when the query starts years later.
export function occurs(start: string, r: Rule, day: string, anyBefore = false) {
  if (day < start || (r.until && day > r.until)) return false;
  const a = date(start),
    b = date(day),
    step = r.interval;
  let index = 0;
  if (r.kind === "monthly" || r.kind === "yearly") {
    const unit = r.kind === "monthly" ? "months" : "years";
    const elapsed =
      unit === "months"
        ? (b.year - a.year) * 12 + b.month - a.month
        : b.year - a.year;
    if (elapsed % step || !a.add({ [unit]: elapsed }).equals(b))
      return anyBefore;
    index = elapsed / step;
  } else if (r.kind === "daily" || r.kind === "weekly") {
    const days = a.until(b).days;
    const every = step * (r.kind === "weekly" ? 7 : 1);
    if (days % every) return anyBefore;
    index = days / every;
  } else {
    const days = [...new Set(weekdays(r).map((d) => (d + 6) % 7))].sort(
      (x, y) => x - y,
    );
    const first = a.dayOfWeek - 1,
      wd = (b.dayOfWeek + 6) % 7;
    const week = Math.floor((a.until(b).days + first) / 7);
    if (anyBefore)
      return days.some(
        (n) => n - first + (n < first ? step * 7 : 0) <= a.until(b).days,
      );
    if (week % step || !days.includes(wd)) return false;
    index =
      (week / step) * days.length +
      days.indexOf(wd) -
      days.filter((n) => n < first).length;
  }
  return !r.count || index < r.count;
}
