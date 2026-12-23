import { localClock } from "../../utils/dates.ts";
import type { Pose } from "./registry.ts";
export function friendHour(now: Date, zone: string, fallback: number) {
  try {
    return localClock(now, zone).hour;
  } catch {
    return fallback;
  }
}
export type Reaction = "HAPPY" | "COMPLETE" | "ERROR" | "DDAY" | "MORNING";
type EventTime = {
  allDay: boolean;
  startsAt: string;
  endsAt: string;
  cancelled?: boolean;
  deleted?: boolean;
  status?: string;
};
export function resolvePose(input: {
  hour: number;
  now: number;
  events?: readonly EventTime[];
  remaining?: number;
  reaction?: Reaction;
  dday?: boolean;
  offline?: boolean;
  loading?: boolean;
  hidden?: boolean;
}): Pose | null {
  if (input.hidden) return null;
  if (input.reaction) return input.reaction;
  if (input.dday) return "DDAY";
  if (input.offline) return "OFFLINE";
  if (input.loading) return "LOADING";
  let soon = false,
    hasEvents = false;
  for (const event of input.events ?? []) {
    if (
      !event ||
      event.cancelled ||
      event.deleted ||
      event.status === "cancelled" ||
      event.status === "deleted"
    )
      continue;
    const start = Date.parse(event.startsAt),
      end = Date.parse(event.endsAt);
    if (!(start < end)) continue;
    hasEvents = true;
    if (event.allDay) continue;
    if (start <= input.now && input.now < end) return "BUSY";
    if (start > input.now && start - input.now <= 1800000) soon = true;
  }
  if (soon) return "UPCOMING";
  if (input.hour >= 23 || input.hour < 6) return "SLEEP";
  if (input.hour < 11) return "MORNING";
  if (input.events && !hasEvents && input.remaining === 0) return "EMPTY";
  return "IDLE";
}
export function completionPose(
  total: number,
  done: number,
  confirmed: boolean,
): Reaction | undefined {
  if (!confirmed) return;
  return total > 0 && done === total ? "COMPLETE" : "HAPPY";
}
