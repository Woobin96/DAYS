import { calculate, featured, calendarDays } from "./dday/calculate.ts";
import type {
  CalendarEvent,
  CalendarSource,
  DDay,
  Task,
  DashboardSummary,
} from "../types/domain";
import { localClock, shiftDay, validDay } from "../utils/dates.ts";

export type EventRow = CalendarEvent & { sourceName: string };
export type WeekData = {
  byDate: Record<string, EventRow[]>;
  specialDates: string[];
};
export interface DashboardReader {
  connected: boolean;
  week(start: string): Promise<WeekData>;
  featured(today: string): Promise<DashboardSummary["featured"]>;
  tasks(date: string): Promise<Task[]>;
  upcoming(today: string): Promise<EventRow[]>;
}

type Records = {
  events: CalendarEvent[];
  sources: CalendarSource[];
  tasks: Task[];
  ddays: DDay[];
};
export function eventDays(event: CalendarEvent, zone: string) {
  const { allDay, startsAt, endsAt } = event;
  if (allDay) {
    if (!validDay(startsAt) || !validDay(endsAt) || endsAt <= startsAt)
      return null;
    return { first: startsAt, last: shiftDay(endsAt, -1) };
  }
  // Date.parse can normalize impossible calendar dates into another month.
  if (typeof startsAt !== "string" || typeof endsAt !== "string" ||
      !validDay(startsAt.slice(0, 10)) || !validDay(endsAt.slice(0, 10)))
    return null;
  const start = Date.parse(startsAt),
    end = Date.parse(endsAt);
  if (!(start < end)) return null;
  return {
    first: localClock(new Date(start), zone).date,
    last: localClock(new Date(end - 1), zone).date,
  };
}
function byTime(a: CalendarEvent, b: CalendarEvent) {
  return (
    Number(b.allDay) - Number(a.allDay) ||
    Date.parse(a.startsAt) - Date.parse(b.startsAt) ||
    a.id.localeCompare(b.id)
  );
}
export function getEventsForDate<T extends CalendarEvent>(
  events: T[],
  date: string,
  zone: string,
) {
  return events
    .filter((event) => {
      const span = eventDays(event, zone);
      return span && span.first <= date && date <= span.last;
    })
    .sort(byTime);
}
export function getUpcomingEvents<T extends CalendarEvent>(
  events: T[],
  today: string,
  zone: string,
) {
  const limit = shiftDay(today, 7);
  return events
    .flatMap((event) => {
      const span = eventDays(event, zone);
      return span && today < span.first && span.first <= limit
        ? [{ event, date: span.first }]
        : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date) || byTime(a.event, b.event))
    .slice(0, 3)
    .map((row) => row.event);
}
export function getFeaturedDday(items: DDay[], today: string) {
  return featured(
    items.map((d) => calculate(d, today)),
    today,
  );
}
export function getTasksForDate(items: Task[], date: string, zone: string) {
  return items.filter((item) => {
    if (item.localDate) return item.localDate === date;
    return (
      item.dueAt &&
      Number.isFinite(Date.parse(item.dueAt)) &&
      localClock(new Date(item.dueAt), zone).date === date
    );
  });
}
export function completion(tasks: Task[]) {
  const count = tasks.filter((task) => task.completed).length;
  return {
    count,
    total: tasks.length,
    percent: tasks.length ? Math.round((count / tasks.length) * 100) : 0,
  };
}

export function dashboardReader(
  userId: string,
  zone: string,
  records?: Records,
  range?: (from: string, to: string) => Promise<EventRow[]>,
  realAccount = !records,
): DashboardReader {
  const owned = (item: { userId: string; deletedAt?: string }) =>
    item.userId === userId && !item.deletedAt;
  const sources = records?.sources.filter(owned) ?? [];
  const events =
    records?.events.filter(owned).flatMap((event) => {
      const source = sources.find((source) => source.id === event.sourceId);
      return source ? [{ ...event, sourceName: source.name ?? "DAYS" }] : [];
    }) ?? [];
  const tasks = records?.tasks.filter(owned) ?? [];
  const ddays = records?.ddays.filter((d) => d.user_id === userId) ?? [];
  const readEvents = async (from: string, to: string) =>
    range ? (await range(from, to)).filter(owned) : events;
  return {
    connected: !!range && realAccount,
    async week(start) {
      const rows = await readEvents(start, shiftDay(start, 7));
      const byDate: WeekData["byDate"] = {};
      for (let i = 0; i < 7; i++) {
        const date = shiftDay(start, i);
        byDate[date] = getEventsForDate(rows, date, zone);
      }
      return {
        byDate,
        specialDates: Object.keys(
          calendarDays(ddays, start, shiftDay(start, 7)),
        ),
      };
    },
    async featured(today) {
      return getFeaturedDday(ddays, today);
    },
    async tasks(date) {
      return getTasksForDate(tasks, date, zone);
    },
    async upcoming(today) {
      const rows = await readEvents(shiftDay(today, 1), shiftDay(today, 8));
      return getUpcomingEvents(rows, today, zone);
    },
  };
}
