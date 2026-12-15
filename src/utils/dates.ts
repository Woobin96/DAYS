export const weekdays = Array.from("일월화수목금토");
export function dateLayout(now: Date, timeZone: string) {
  const date = new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const [year, month, day] = date.split("-").map(Number);
  const utc = (n: number) => new Date(Date.UTC(year, month - 1, n));
  const weekday = utc(day).getUTCDay();
  const week = weekdays.map((_, i) => utc(day - weekday + i).getUTCDate());
  const offset = utc(1).getUTCDay();
  const grid = Array.from(
    { length: offset + new Date(Date.UTC(year, month, 0)).getUTCDate() },
    (_, i) => (i < offset ? null : i - offset + 1),
  );
  return { year, month, day, weekday, week, grid };
}
