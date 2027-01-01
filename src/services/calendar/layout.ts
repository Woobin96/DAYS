import type { Occurrence } from "./types";
import { eventDays } from "../dashboard.ts";
// Match the widget's source and occurrence identity without changing the edit id.
export function occurrenceKey(event: Occurrence) {
  return JSON.stringify([event.sourceId, event.id, event.originalDay]);
}

export function indexEvents(rows: Occurrence[], dates: string[], zone: string) {
  const byDay: Record<string, Occurrence[]> = {};
  for (const date of dates) byDay[date] = [];
  const seen = new Set<string>();
  let invalid = 0;
  for (const row of rows) {
    if (row?.deletedAt || row?.google?.status === "cancelled") continue;
    if (typeof row?.id !== "string" || !row.id || !row.master ||
        typeof row.title !== "string" || !row.title.trim() ||
        typeof row.startsAt !== "string" || typeof row.endsAt !== "string" ||
        typeof row.allDay !== "boolean") {
      invalid++;
      continue;
    }
    const span = eventDays(row, zone);
    if (!span) {
      invalid++;
      continue;
    }
    const key = occurrenceKey(row);
    if (seen.has(key)) continue;
    seen.add(key);
    for (const date of dates)
      if (span.first <= date && date <= span.last) byDay[date].push(row);
  }
  for (const date of dates)
    byDay[date].sort((a, b) => Number(b.allDay) - Number(a.allDay) ||
      Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.id.localeCompare(b.id));
  return { byDay, invalid };
}

type Bar = { key: string; event: Occurrence; left: number; right: number; lane: number };

// Reserve one lane for the entire clipped span, including any interior gaps.
export function weeks(days: string[], byDay: Record<string, Occurrence[]>, limit: number, reserveMore = false) {
  const result = [];
  let previous = new Map<string, number>();
  for (let offset = 0; offset < days.length; offset += 7) {
    const dates = days.slice(offset, offset + 7);
    const spans = new Map<string, Bar>();
    dates.forEach((date, i) => {
      for (const event of byDay[date] ?? []) {
        const key = occurrenceKey(event);
        const span = spans.get(key);
        if (span) span.right = i;
        else spans.set(key, { key, event, left: i, right: i, lane: -1 });
      }
    });
    const bars: Bar[] = [];
    const masks = Array(limit).fill(0);
    const hidden = dates.map(d => byDay[d]?.length ?? 0);
    // Preoccupy the last lane only on dates that need an overflow action.
    if (reserveMore) hidden.forEach((count, i) => {
      if (count > limit) masks[limit - 1] |= 1 << i;
    });
    const next = new Map<string, number>();
    for (const bar of [...spans.values()].sort((a, b) =>
      Number(previous.has(b.key)) - Number(previous.has(a.key)) ||
      (b.right - b.left) - (a.right - a.left) || a.left - b.left)) {
      const mask = (2 ** (bar.right + 1) - 2 ** bar.left);
      const old = previous.get(bar.key);
      const lane = old !== undefined && !(masks[old] & mask)
        ? old : masks.findIndex(value => !(value & mask));
      if (lane < 0) continue;
      masks[lane] |= mask;
      bar.lane = lane;
      bars.push(bar);
      next.set(bar.key, lane);
      for (let i = bar.left; i <= bar.right; i++) hidden[i]--;
    }
    previous = next;
    result.push({ dates, bars, hidden });
  }
  return result;
}

type Slot = { event: Occurrence; top: number; bottom: number; column: number; count: number };

// All coordinates are elapsed minutes from local midnight, also on 23/25-hour days.
export function columns(events: Occurrence[], start: number, end: number, minimum: number) {
  const height = (end - start) / 60000;
  const slots: Slot[] = [];
  for (const event of events) {
    const a = Date.parse(event.startsAt), b = Date.parse(event.endsAt);
    if (event.allDay || !(a < b && a < end && b > start)) continue;
    const top = Math.max(0, Math.min(height - minimum, (a - start) / 60000));
    const bottom = Math.min(height, Math.max(top + minimum, (b - start) / 60000));
    slots.push({ event, top, bottom, column: 0, count: 1 });
  }
  slots.sort((a, b) => a.top - b.top || b.bottom - a.bottom || a.event.id.localeCompare(b.event.id));
  let first = 0, until = 0;
  const ends: number[] = [];
  function finish(i: number) {
    while (first < i) slots[first++].count = ends.length;
    ends.length = 0;
  }
  slots.forEach((slot, i) => {
    if (slot.top >= until) finish(i);
    const free = ends.findIndex(value => value <= slot.top);
    slot.column = free < 0 ? ends.length : free;
    ends[slot.column] = slot.bottom;
    until = Math.max(until, slot.bottom);
  });
  finish(slots.length);
  return slots;
}
