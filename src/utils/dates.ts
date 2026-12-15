export const weekdays = Array.from("일월화수목금토");
const formatters = new Map<string, Intl.DateTimeFormat>();
export function localClock(instant: Date, timeZone: string) {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    formatters.set(timeZone, formatter);
  }
  const { year, month, day, hour, minute } = Object.fromEntries(
    formatter.formatToParts(instant).map(({ type, value }) => [type, value]),
  );
  return {
    date: year + "-" + month + "-" + day,
    time: hour + ":" + minute,
    hour: Number(hour),
  };
}
// YYYY-MM-DD is a calendar key. UTC arithmetic here avoids host timezone and DST shifts.
export function shiftDay(date: string, offset: number) {
  const cursor = new Date(date + "T00:00:00Z");
  cursor.setUTCDate(cursor.getUTCDate() + offset);
  return cursor.toISOString().slice(0, 10);
}
export function validDay(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    shiftDay(value, 0) === value
  );
}
export function weekdayOf(date: string) {
  return new Date(date + "T00:00:00Z").getUTCDay();
}
export function weekOf(date: string, start: 0 | 1 = 1) {
  const offset = (weekdayOf(date) - start + 7) % 7;
  return Array.from({ length: 7 }, (_, i) => shiftDay(date, i - offset));
}
export function dateLabel(date: string, full = false) {
  const [year, month, day] = date.split("-").map(Number);
  return (
    (full ? year + "년 " : "") +
    month +
    "월 " +
    day +
    "일 " +
    weekdays[weekdayOf(date)] +
    "요일"
  );
}
export function greeting(hour: number) {
  if (hour < 5 || hour >= 22) return "오늘 하루도 수고했어요.";
  if (hour < 12) return "좋은 아침이에요.";
  if (hour < 18) return "오늘도 좋은 하루.";
  return "편안한 저녁 보내세요.";
}
export function dateLayout(now: Date, timeZone: string) {
  const { date } = localClock(now, timeZone);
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
