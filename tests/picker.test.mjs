import assert from "node:assert/strict";
import test from "node:test";
import {
  initialSelection,
  pickerLabel,
  selectMonth,
} from "../src/utils/picker.ts";
import { localClock } from "../src/utils/dates.ts";
import { blank } from "../src/services/task/model.ts";
import { validateTask } from "../src/services/task/logic.ts";
import { initialDay } from "../src/services/dday/model.ts";
import { calculate, validate } from "../src/services/dday/calculate.ts";
import { updates } from "../src/services/account/updates.ts";
import { readFileSync } from "node:fs";

test("Picker · 날짜 미지정과 선택 전 임시값 구분, 시간대 변경 후에도 날짜 유지", () => {
  const now = new Date("2028-02-28T15:01:00Z");
  const seoul = localClock(now, "Asia/Seoul").date;
  const ny = localClock(now, "America/New_York").date;
  assert.equal(initialSelection("date", "", seoul), "2028-02-29");
  assert.equal(initialSelection("date", "", ny), "2028-02-28");
  assert.equal(initialSelection("date", seoul, ny), seoul);
  assert.equal(initialSelection("month", seoul, ny), "2028-02-01");
  assert.equal(pickerLabel("", false), "날짜 선택");
  assert.equal(pickerLabel("2027-01-07", false), "2027년 1월 7일 (목)");
  assert.equal(pickerLabel(seoul, false), "2028년 2월 29일 (화)");
});
test("Picker · 월말과 윤일을 해당 달의 유효한 날짜로 조정", () => {
  assert.equal(selectMonth("2028-01-31", 2028, 2), "2028-02-29");
  assert.equal(selectMonth("2028-02-29", 2027, 2), "2027-02-28");
  assert.equal(selectMonth("2027-03-31", 2027, 4), "2027-04-30");
  assert.equal(selectMonth("2027-12-31", 2028, 1), "2028-01-31");
});
test("Picker · 24시간제의 모든 분과 미지정 시간", () => {
  assert.equal(pickerLabel("", true), "시간 선택");
  for (let i = 0; i < 1440; i++) {
    const t = [Math.floor(i / 60), i % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(":");
    assert.equal(initialSelection("time", t, "2027-01-01"), t);
    assert.equal(pickerLabel(t, true), t);
  }
});
test("Picker · 디데이 시작일, 날짜 없는 할 일, 반복 종료일 검증", () => {
  const day = "2028-02-29";
  const d = { ...initialDay("owner", "item", day, "#FF9355"), title: "여행" };
  assert.equal(calculate(d, "2028-02-28").value, "D-1");
  assert.ok(validate({ ...d, start_date: day }));
  assert.ok(!validate({ ...d, start_date: null }));
  const task = { ...blank("Asia/Seoul"), title: "준비" };
  assert.ok(!validateTask(task));
  assert.ok(validateTask({ ...task, due_time: "12:01" }));
  const repeated = {
    ...task,
    due_date: day,
    start_date: day,
    recurrence_rule: {
      kind: "daily",
      interval: 1,
      days: [],
      until: day,
      count: null,
    },
  };
  assert.ok(!validateTask(repeated));
  assert.ok(
    validateTask({
      ...repeated,
      recurrence_rule: { ...repeated.recurrence_rule, until: "2028-02-28" },
    }),
  );
});
test("MY · 업데이트 내역 맨 위에 현재 버전 표시", () => {
  const { version } = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  );
  assert.equal(updates[0].version, version);
  assert.equal(new Set(updates.map((u) => u.version)).size, updates.length);
});
