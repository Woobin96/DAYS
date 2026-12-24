import type { Occurrence } from "../../services/calendar/types";
import { isHoliday } from "../../services/calendar/dates.ts";
import { eventDays } from "../../services/dashboard.ts";
import { localClock } from "../../utils/dates.ts";
import type { Accent } from "../../types/domain";
import type { WidgetSnapshotV1 } from "./schema";

// Preserve civil all-day boundaries and use the last occupied instant for timed events.
export function calendarEvents(
  rows: Occurrence[],
  zone: string,
  colors: Record<Accent, string>,
): WidgetSnapshotV1["events"] {
  const events: WidgetSnapshotV1["events"] = [];
  const seen = new Set<string>();
  for (const e of rows) {
    if (e.linked || e.deletedAt || e.google?.status === "cancelled") continue;
    const span = eventDays(e, zone);
    if (!span) continue;
    const key = JSON.stringify([e.sourceId, e.id, e.originalDay]);
    if (seen.has(key)) continue;
    seen.add(key);
    events.push({
      id: e.id,
      original: e.originalDay,
      source: e.sourceId,
      title: Array.from(e.title?.trim() || "(제목 없음)")
        .slice(0, 150)
        .join(""),
      from: span.first,
      to: span.last,
      startMs: e.allDay ? undefined : Date.parse(e.startsAt),
      endMs: e.allDay ? undefined : Date.parse(e.endsAt),
      time: e.allDay ? "" : localClock(new Date(e.startsAt), zone).time,
      color: e.google?.color ?? colors[e.color ?? "primary"],
      holiday: isHoliday(e),
    });
  }
  return events.sort(
    (a, b) =>
      a.time.localeCompare(b.time) ||
      a.id.localeCompare(b.id) ||
      a.original.localeCompare(b.original),
  );
}
