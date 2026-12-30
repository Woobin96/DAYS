import test from "node:test";
import assert from "node:assert/strict";
import { advance, monthDays, timeAxis } from "../src/services/calendar/dates.ts";
import { columns, indexEvents, weeks } from "../src/services/calendar/layout.ts";

const dates = Array.from({ length: 14 }, (_, i) => "2024-03-" + String(i + 1).padStart(2, "0"));
function event(id, startsAt = dates[0], endsAt = dates[1], title = "일") {
  return { id: String(id), title, master: { id }, startsAt, endsAt, allDay: startsAt.length === 10 };
}

test("month boundaries, leap years and week origin", () => {
  assert.equal(advance("2024-01-31", "month", 1), "2024-02-29");
  assert.equal(advance("2024-02-29", "month", 12), "2025-02-28");
  assert.equal(advance("2024-12-31", "agenda", 1), "2025-01-31");
  assert.equal(advance("2024-01-31", "month", -1), "2023-12-31");
  assert.equal(monthDays("2024-09-30", 1)[0], "2024-08-26");
  assert.equal(monthDays("2024-09-30")[0], "2024-09-01");
});

test("density counts, identity, Unicode and exclusive end", () => {
  for (const n of [0, 1, 10, 50, 100]) {
    const rows = Array.from({ length: n }, (_, i) =>
      event(i, dates[0], dates[1], ["일", "A".repeat(100), "한1!🙂".repeat(100)][i % 3]));
    const { byDay } = indexEvents([...rows, ...rows], dates, "Asia/Seoul");
    assert.equal(byDay[dates[0]].length, n);
    assert.equal(byDay[dates[1]].length, 0);
    for (const cap of [1, 2, 6]) {
      const [week] = weeks(dates, byDay, cap);
      assert.equal(week.hidden[0], Math.max(n - cap, 0));
      assert.equal(week.bars.length, Math.min(n, cap));
    }
  }
});

test("spans stay connected and retain lane across weeks", () => {
  const rows = [event("long", "2023-12-31", "2024-04-01"),
    event("b", dates[5], dates[9]), event("short", dates[5], dates[6])];
  const { byDay } = indexEvents(rows, dates, "UTC");
  const [a, b] = weeks(dates, byDay, 2);
  assert.equal(a.hidden[5], 1);
  assert.equal(a.bars[1].lane, b.bars[1].lane);
  assert.equal(a.bars[1].right, 6);
  assert.equal(b.bars[1].left, 0);
  assert.equal(b.bars[1].right, 1);
});

test("invalid, cancelled, midnight and overnight", () => {
  const rows = [null, event("bad", dates[1], dates[0]), event("missing", "", ""),
    { ...event("cancel"), google: { status: "cancelled" } },
    event("a", "2024-03-01T14:00Z", "2024-03-01T15:00Z"),
    event("b", "2024-03-01T14:00Z", "2024-03-01T15:01Z")];
  const { byDay, invalid } = indexEvents(rows, dates, "Asia/Seoul");
  assert.equal(invalid, 3);
  assert.equal(byDay[dates[0]].length, 2);
  assert.equal(byDay[dates[1]].length, 1);
  assert.equal(indexEvents(rows, dates, "UTC").byDay[dates[1]].length, 0);
});

test("parallel columns reuse free lanes and isolate clusters", () => {
  const start = Date.parse("2024-03-10T05:00Z");
  const at = m => new Date(start + m * 60000).toISOString();
  const slots = columns([event(1, at(-10), at(60)), event(2, at(30), at(90)),
    event(3, at(60), at(61)), event(4, at(1300), at(1500))], start, Date.parse(at(1380)), 48);
  assert.equal(slots[0].top, 0);
  assert.equal(slots[0].count, 2);
  assert.equal(slots[0].column, slots[2].column);
  assert.equal(slots[2].bottom, 108);
  assert.equal(slots[3].count, 1);
  assert.equal(slots[3].bottom, 1380);
  const many = columns(Array.from({ length: 100 }, (_, i) => event(i, at(0), at(1))),
    start, Date.parse(at(1500)), 48);
  assert.equal(new Set(many.map(s => s.column)).size, 100);
  assert.equal(many[0].count, 100);
});

test("DST axes use elapsed time between civil midnights", () => {
  const short = timeAxis("2024-03-10", "America/New_York");
  const long = timeAxis("2024-11-03", "America/New_York");
  assert.equal(short.minutes, 1380);
  assert.equal(short.hours.includes("02:00"), false);
  assert.equal(long.minutes, 1500);
  assert.equal(long.hours.filter(x => x === "01:00").length, 2);
  assert.equal(timeAxis("2024-02-29", "Asia/Seoul").minutes, 1440);
});
