import { Temporal } from "@js-temporal/polyfill";
import { shiftDay } from "../../utils/dates.ts";
export const daysTogether = (since: string, today: string) =>
  Temporal.PlainDate.from(since).until(today).days + 1;
export function milestones(since: string, from: string, to: string) {
  const anchor = Temporal.PlainDate.from(since);
  const result = [1, 100, 200, 300, 500, 1000].map((n) => ({
    id: "d" + n,
    day: shiftDay(since, n - 1),
    title: n === 1 ? "사귄 날" : n + "일",
  }));
  for (
    let y = Math.max(anchor.year + 1, Number(from.slice(0, 4)));
    y <= Number(to.slice(0, 4));
    y++
  ) {
    result.push({
      id: "y" + y,
      day: anchor.with({ year: y }).toString(),
      title: y - anchor.year + "주년",
    });
  }
  return result.filter((x) => x.day >= from && x.day < to);
}
