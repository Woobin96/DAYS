import {
  distance,
  hundreds,
  yearDate,
} from "../../../supabase/functions/_shared/anniversary.ts";
import { shiftDay } from "../../utils/dates.ts";
export const daysTogether = (since: string, today: string) =>
  distance(since, today) + 1;
export function milestones(since: string, from: string, to: string) {
  const year = Number(since.slice(0, 4));
  const result = [1, ...hundreds(since, from, to, 1)].map((n) => ({
    id: "d" + n,
    day: shiftDay(since, n - 1),
    title: n === 1 ? "사귄 날" : n + "일",
  }));
  for (
    let y = Math.max(year + 1, Number(from.slice(0, 4)));
    y <= Number(to.slice(0, 4));
    y++
  ) {
    result.push({
      id: "y" + y,
      day: yearDate({ target_date: since }, y),
      title: y - year + "주년",
    });
  }
  return result.filter((x) => x.day >= from && x.day < to);
}
