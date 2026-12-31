import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import {
  allowedDay, boundedDay, clockValue, initialSelection, monthCells, rangeError,
  selectMonth, snapIndex, wheelHour, yearPage,
} from "../src/utils/picker.ts";
import { formatClock } from "../src/services/account/settings.ts";
import { wallTime } from "../src/services/calendar/dates.ts";
import { adjust } from "../src/services/calendar/adjust.ts";

test("wheel round trips every stored minute in both MY formats", () => {
  for (let n = 0; n < 1440; n++) {
    const h = Math.floor(n / 60), m = n % 60;
    const stored = String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
    assert.equal(clockValue(wheelHour(h, false), m), stored);
    assert.equal(clockValue(wheelHour(h, true), m, Number(h >= 12)), stored);
    assert.equal(initialSelection("time", stored, "2026-12-31"), stored);
  }
  assert.equal(formatClock("00:00", true), "오전 12:00");
  assert.equal(formatClock("12:00", true), "오후 12:00");
  assert.equal(formatClock("23:59", true), "오후 11:59");
  assert.equal(clockValue(6, 0, 0), "06:00");
  assert.deepEqual([-30, 23, 24, 95, 3000].map(x => snapIndex(x, 48, 60)), [0, 0, 1, 2, 59]);
});

test("compact year pages, month edges and leap years", () => {
  for (let y = 1; y <= 9999; y++) {
    assert.ok(yearPage(y) <= y && y < yearPage(y) + 12);
  }
  assert.equal(selectMonth("2028-02-29", 2029, 2), "2029-02-28");
  assert.equal(selectMonth("2027-01-31", 2027, 4), "2027-04-30");
  for (const date of ["0001-01-01", "2028-02-29", "2026-12-31", "9999-12-31"]) {
    const cells = monthCells(date);
    assert.ok(cells.includes(date));
    assert.equal(cells.length % 7, 0);
    assert.ok(cells.length <= 42);
  }
  assert.ok(!allowedDay("0000-12-31"));
  assert.ok(!allowedDay("+010000-01-01"));
});

test("range is inclusive, open-ended only when allowed, and never reversed", () => {
  const day = "2028-02-29";
  assert.equal(rangeError(day, day), "");
  assert.equal(rangeError(day, "", true), "");
  assert.ok(rangeError(day, ""));
  assert.ok(rangeError(day, "2028-02-28"));
  assert.ok(rangeError("2027-02-29", day));
  assert.ok(!allowedDay(day, "2028-03-01"));
  assert.ok(!allowedDay(day, undefined, "2028-02-28"));
  assert.ok(allowedDay(day, day, day));
  assert.ok(!allowedDay("2027-02-29"));
  assert.equal(boundedDay("2028-01-15", day), day);
  assert.equal(boundedDay("2028-03-15", undefined, day), day);
});

test("civil time, DST gap and overlap use the existing event policy", () => {
  const zone = "America/New_York";
  assert.throws(() => wallTime("2026-03-08", "02:30", zone));
  assert.equal(Date.parse(wallTime("2026-11-01", "01:30", zone)), Date.parse("2026-11-01T05:30Z"));
  assert.equal(Date.parse(wallTime("2026-12-31", "06:00", "Asia/Seoul")), Date.parse("2026-12-30T21:00Z"));
  const event = { start: "2026-12-31", end: "2026-12-31", from: "08:00", to: "09:00", zone };
  const late = adjust(event, { from: "23:59" }, false);
  assert.deepEqual([late.end, late.to], ["2027-01-01", "00:59"]);
  assert.equal(adjust(event, { from: "07:01" }, true).to, "09:00");
});

test("application inputs do not use OS date/time pickers or native select", () => {
  function scan(dir) {
    for (const file of readdirSync(dir, { withFileTypes: true })) {
      const name = join(dir, file.name);
      if (file.isDirectory()) scan(name);
      else if (/\.[jt]sx?$/.test(name))
        assert.doesNotMatch(readFileSync(name, "utf8"),
          /@react-native-picker\/picker|@react-native-community\/datetimepicker|react-native-(?:modal-)?date(?:time)?-picker|(?:Date|Time)PickerAndroid|<select\b|type=["'](?:time|date|month|datetime-local)["']/i, name);
    }
  }
  for (const root of ["src", "app"]) scan(fileURLToPath(new URL("../" + root, import.meta.url)));
});
