import type { dark } from "@/theme/tokens";
import type { EventRow } from "@/services/dashboard";
import type { Occurrence } from "@/services/calendar/types";

export function nextSchedule(
  events: EventRow[] | undefined,
  now: Date,
  today: string,
  selected: string,
) {
  if (today !== selected) return;
  return events
    ?.filter((e) => !e.allDay && Date.parse(e.startsAt) > now.getTime())
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0];
}

export function eventColor(event: EventRow, colors: typeof dark) {
  return event.google?.color ?? colors[event.color ?? "blue"];
}

export function categoryLabel(
  event: EventRow & Partial<Pick<Occurrence, "categoryName">>,
) {
  return event.google
    ? event.sourceName
    : event.categoryName || event.sourceName;
}

export function summaryValues(
  events: { count?: number; failed?: boolean },
  tasks: { remaining?: number; failed: boolean; more: boolean },
  routine: {
    preview: boolean;
    ready: boolean;
    error: string;
    total: number;
    percent: number;
  },
) {
  const error = "조회 실패";
  return [
    events.failed ? error : events.count,
    tasks.failed
      ? error
      : tasks.remaining === undefined
        ? undefined
        : tasks.more
          ? tasks.remaining + "+"
          : tasks.remaining,
    routine.preview
      ? "로그인 필요"
      : routine.error
        ? error
        : !routine.ready
          ? undefined
          : routine.total
            ? routine.percent
            : "예정 없음",
  ] as const;
}
