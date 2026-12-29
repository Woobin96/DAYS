import { test } from "node:test";
import assert from "node:assert/strict";
import {
  celebration,
  stats,
  widgetData,
  schedule,
  opportunities,
  indexRoutine,
  summary,
  schedules,
} from "../src/services/routine/model.ts";
import { localClock, shiftDay } from "../src/utils/dates.ts";
const rule = {
  effective: "2023-12-25",
  start_day: "2023-12-25",
  days: schedules.매일,
  goal: 1,
};
const log = (day, amount = 1, mine = true) => ({
  day,
  amount,
  mine,
  revision: 1,
});
const routine = (logs = [], values = {}) =>
  indexRoutine({ title: "walk", periods: [rule], logs, ...values });
test("MWF streak across year-end ignores gaps, today and resets on a missed planned day", () => {
  const r = routine(
    ["2023-12-27", "2023-12-29", "2024-01-01"].map((d) => log(d)),
    { periods: [{ ...rule, days: [1, 3, 5] }] },
  );
  assert.equal(stats(r, "2024-01-03").current, 3);
  assert.equal(stats(r, "2024-01-04").current, 0);
  assert.equal(stats(r, "2024-01-04").best, 3);
  assert.equal(stats(r, "2024-01-04").week, 50);
  assert.equal(stats(r, "2024-01-04").month, 50);
  assert.equal(
    stats(routine(r.logs.slice(1), { periods: r.periods }), "2024-01-03")
      .current,
    2,
  );
});
test("pause, leap day and changing goal preserve history", () => {
  const r = routine(
    [log("2024-02-26"), log("2024-02-29", 3), log("2024-03-01", 2)],
    {
      periods: [
        { ...rule, effective: "2024-02-29", goal: 3 },
        { ...rule, effective: "2024-02-27", paused: true },
        rule,
      ],
    },
  );
  assert.equal(stats(r, "2024-03-01").current, 2);
  assert.equal(stats(r, "2024-03-01").total, 2);
  assert.equal(summary([r], "2024-02-28").total, 0);
  assert.equal(summary([r], "2024-03-01").percent, 67);
  assert.equal(summary([r], "2024-03-01").done, 0);
  assert.equal(opportunities(r, "2024-02-26", "2024-03-01"), 3);
});
test("daily, weekdays, weekends, custom and inclusive end match day enumeration", () => {
  for (const days of [...Object.values(schedules), [0, 3, 5]]) {
    const r = routine([], {
      periods: [{ ...rule, days, end_day: "2024-03-31" }],
    });
    const from = "2023-12-24";
    let n = 0;
    for (let i = 0; i < 125; i++) {
      const d = shiftDay(from, i);
      if (schedule(r, d)) n++;
      assert.equal(opportunities(r, from, d), n);
    }
  }
});
test("four pair outcomes, partial progress, widget never includes shared data", () => {
  const d = "2024-02-29";
  for (const mine of [0, 1])
    for (const partner of [0, 1]) {
      const a = routine([log(d, mine), log(d, partner, false)], {
        pair_id: "p",
        title: "private partner data",
      });
      const s = summary([a], d);
      assert.equal(s.done, mine * partner);
      assert.equal(s.percent, 50 * (mine + partner));
      assert.equal(stats(a, d).total, s.done);
      const widget = widgetData([a, routine([log(d)])], d);
      assert.equal(widget.total, 1);
      assert.equal(widget.week.length, 7);
      assert.equal(widget.percent, 100);
      assert(!JSON.stringify(widget).includes("partner"));
    }
});
test("Seoul midnight stable regardless of device zone and milestone boundaries", () => {
  for (const offset of ["2024-02-29T15:00:00Z", "2024-02-29T07:00:00-08:00"]) {
    const t = new Date(offset);
    assert.equal(localClock(t, "Asia/Seoul").date, "2024-03-01");
    assert.equal(localClock(new Date(+t - 1), "Asia/Seoul").date, "2024-02-29");
  }
  for (const n of [7, 14, 30, 100])
    assert.match(celebration(n, false, false), new RegExp(n + "회"));
  assert.equal(celebration(6, false, false), "");
  assert.match(celebration(1, true, true), /첫 루틴.*모두 완료/);
});
