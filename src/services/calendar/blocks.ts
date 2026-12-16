import { localClock } from "../../utils/dates.ts";
import type { Occurrence } from "./types";
export function minutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}
export function blocks(events: Occurrence[], date: string, zone: string) {
  const rows = events
    .filter((e) => !e.allDay)
    .map((event) => {
      const start = localClock(new Date(event.startsAt), zone);
      const end = localClock(new Date(event.endsAt), zone);
      const top = start.date < date ? 0 : minutes(start.time);
      const bottom = end.date > date ? 1440 : minutes(end.time);
      const height = Math.min(1440 - top, Math.max(24, bottom - top));
      return { event, top, height, lane: 0, columns: 1 };
    })
    .sort((a, b) => a.top - b.top);
  let group = 0;
  let ends: number[] = [];
  function close(end: number) {
    for (let i = group; i < end; i++) rows[i].columns = ends.length;
  }
  rows.forEach((row, index) => {
    if (ends.every((end) => end <= row.top)) {
      close(index);
      group = index;
      ends = [];
    }
    const free = ends.findIndex((end) => end <= row.top);
    row.lane = free === -1 ? ends.length : free;
    ends[row.lane] = row.top + row.height;
  });
  close(rows.length);
  return rows;
}
