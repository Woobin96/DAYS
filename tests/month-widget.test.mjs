import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calendarEvents } from "../src/features/widgets/calendar.ts";
import { monthDays } from "../src/services/calendar/dates.ts";
import { weekdayOf } from "../src/utils/dates.ts";

const event = {
  id: "id",
  title: "같은 이름",
  sourceId: "days",
  originalDay: "2026-12-21",
  startsAt: "2026-12-21",
  endsAt: "2026-12-25",
  allDay: true,
};
const rows = (items) =>
  calendarEvents(items, "Asia/Seoul", { primary: "#FF9355" });
test("monthly Sunday grid: 4, 5, 6 weeks, leap February and previous year", () => {
  for (const [month, first, last, count] of [
    ["2026-02", "2026-02-01", "2026-02-28", 28],
    ["2024-02", "2024-01-28", "2024-03-02", 35],
    ["2026-08", "2026-07-26", "2026-09-05", 42],
    ["2027-01", "2026-12-27", "2027-02-06", 42],
  ]) {
    const grid = monthDays(month + "-10");
    assert.equal(grid[0], first);
    assert.equal(grid.at(-1), last);
    assert.equal(grid.length, count);
    assert.equal(new Set(grid).size, count);
    grid.forEach((day, i) => assert.equal(weekdayOf(day), i % 7));
  }
});
test("exclusive all-day ends, Google holiday, source IDs and cancellation", () => {
  const remote = {
    ...event,
    sourceId: "kr",
    google: {
      calendar: "ko.south_korea#holiday@group.v.calendar.google.com",
      color: "#66AADD",
    },
  };
  const data = rows([
    event,
    remote,
    event,
    { ...event, id: "deleted", deletedAt: "x" },
    { ...event, id: "bad", endsAt: "invalid" },
    { ...event, id: "linked", linked: true },
    {
      ...remote,
      id: "cancelled",
      google: { ...remote.google, status: "cancelled" },
    },
  ]);
  assert.equal(data.length, 2);
  assert.equal(data[0].to, "2026-12-24");
  assert.equal(data.find((r) => r.holiday).color, "#66AADD");
  assert.equal(rows([{ ...event, title: " " }])[0].title, "(제목 없음)");
  assert.equal(
    rows([{ ...event, title: "🌱".repeat(200) }])[0].title,
    "🌱".repeat(150),
  );
});
test("timed end instants, midnight seconds and DST", () => {
  const timed = {
    ...event,
    allDay: false,
    startsAt: "2026-12-21T23:30:00+09:00",
    endsAt: "2026-12-22T00:00:00+09:00",
  };
  assert.equal(rows([timed])[0].to, "2026-12-21");
  assert.equal(
    rows([{ ...timed, endsAt: "2026-12-22T00:00:01+09:00" }])[0].to,
    "2026-12-22",
  );
  assert.equal(rows([{ ...timed, endsAt: timed.startsAt }]).length, 0);
  const dst = {
    ...timed,
    startsAt: "2026-03-08T01:45:00-05:00",
    endsAt: "2026-03-08T03:30:00-04:00",
  };
  const result = calendarEvents([dst], "America/New_York", {
    primary: "#FF9355",
  })[0];
  assert.equal(result.endMs - result.startMs, 45 * 60000);
  assert.equal(result.time, "01:45");
});
test("month provider and targets", () => {
  const xml = readFileSync(
    "plugins/days-widget/res/xml/days_widget_month.xml",
    "utf8",
  );
  assert.match(xml, /minResizeWidth="276dp"/);
  assert.match(xml, /minResizeHeight="272dp"/);
  const layout = readFileSync(
    "plugins/days-widget/res/layout/days_widget_calendar_panel.xml",
    "utf8",
  );
  for (const key of [
    "widget_prev",
    "widget_next",
    "month_today",
    "month_create",
    "month_canvas",
    "widget_grid",
  ])
    assert(layout.includes("@+id/" + key));
  assert(!layout.includes("widget_rows"));
});
