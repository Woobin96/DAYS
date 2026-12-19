import { eventDays } from "../dashboard.ts";
import type { Occurrence } from "./types";
export function agendaRows(items: Occurrence[], zone: string) {
  return items
    .map((event) => ({ event, day: eventDays(event, zone)!.first }))
    .sort(
      (a, b) =>
        a.day.localeCompare(b.day) ||
        Number(b.event.allDay) - Number(a.event.allDay) ||
        Date.parse(a.event.startsAt) - Date.parse(b.event.startsAt),
    );
}
