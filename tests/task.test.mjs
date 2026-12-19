import test from "node:test";
import assert from "node:assert/strict";
import { blank, sorts } from "../src/services/task/model.ts";
import {
  occurs,
  expandTasks,
  progress,
  change,
  applyChange,
  group,
  overdue,
  validateTask,
  filterRows,
  widgetTask,
} from "../src/services/task/logic.ts";
const start = "2026-12-31";
const rule = { kind: "daily", interval: 1, count: null, until: null, days: [] };
const m = {
  ...blank("Asia/Seoul", start),
  title: "출발",
  id: "t",
  user_id: "a",
  cutoff: null,
  revision: 1,
  created_at: "",
  exceptions: [],
  recurrence_rule: rule,
  subitems: [{ title: "숙소", id: "one", done: false }],
};
const range = { from: start, to: "2027-01-04", scope: "calendar" };
const now = new Date("2026-12-31T14:00:00Z");
test("제목 단독, 유효하지 않은 시간·반복·시작일", () => {
  const v = { ...blank("Asia/Seoul"), title: "제목" };
  assert.equal(validateTask(v), undefined);
  for (const bad of [
    { title: " " },
    { due_date: "2026-02-29" },
    { due_time: "23:77" },
    { start_date: "2027-01-01" },
    { recurrence_rule: { ...rule, interval: 0 } },
    { recurrence_rule: { ...rule, kind: "custom" } },
    { recurrence_rule: { ...rule, count: 0 } },
  ])
    assert.ok(validateTask({ ...m, ...bad }));
  assert.equal(expandTasks({ ...m, ...v }, range).length, 0);
  assert.equal(
    expandTasks({ ...m, ...v }, { ...range, scope: "all" }).length,
    1,
  );
});
test("평일·주말·매주·간격과 지정 요일·종료 조건", () => {
  const dates = (opts) =>
    expandTasks({ ...m, recurrence_rule: { ...rule, ...opts } }, range).map(
      (x) => x.due_date,
    );
  assert.deepEqual(dates({ kind: "weekday" }), [start, "2027-01-01"]);
  assert.deepEqual(dates({ kind: "weekend" }), ["2027-01-02", "2027-01-03"]);
  assert.deepEqual(dates({ interval: 2, count: 2 }), [start, "2027-01-02"]);
  assert.deepEqual(dates({ until: start }), [start]);
  assert(occurs(start, { ...rule, kind: "weekly", interval: 2 }, "2027-01-14"));
  assert(
    !occurs(start, { ...rule, kind: "weekly", interval: 2 }, "2027-01-07"),
  );
  const selected = { ...rule, kind: "custom", days: [1, 4], count: 2 };
  assert(occurs(start, selected, "2027-01-04"));
  assert(!occurs(start, selected, "2027-01-07"));
});
test("월말과 윤일은 원래 날짜를 기준으로 해당 월 마지막 날까지 보정", () => {
  const monthly = { ...rule, kind: "monthly" };
  assert(occurs("2024-01-31", monthly, "2024-02-29"));
  assert(occurs("2024-01-31", monthly, "2024-03-31"));
  assert(!occurs("2024-01-31", monthly, "2024-03-29"));
  assert(occurs("2024-02-29", { ...rule, kind: "yearly" }, "2025-02-28"));
});
test("회차 완료, 체크 보존, 진행률 및 규칙 변경", () => {
  const first = expandTasks(m, range)[0];
  const done = {
    ...first,
    completed_at: now.toISOString(),
    subitems: first.subitems.map((s) => ({ ...s, done: true })),
  };
  const edited = applyChange(m, change(first, done));
  const rows = expandTasks(edited, range);
  assert.equal(rows.length, 4);
  assert(rows[0].completed_at);
  assert(!rows[1].completed_at);
  assert.equal(rows[1].subitems[0].done, false);
  assert.deepEqual(progress(rows, start), { total: 1, done: 1, percent: 100 });
  assert.equal(progress([], start).percent, 0);
  const undone = applyChange(
    edited,
    change(rows[0], { ...rows[0], completed_at: null }),
  );
  assert(expandTasks(undone, range)[0].subitems[0].done);
  const changed = applyChange(
    edited,
    change(rows[0], { ...m, due_date: "2027-01-01" }, "save"),
  );
  assert(expandTasks(changed, range)[0].completed_at);
});
test("이번 회차 수정·이동, 중복 방지, 삭제 범위·캘린더 숨김", () => {
  const [first, second] = expandTasks(m, range);
  const moved = applyChange(
    m,
    change(first, { ...first, due_date: "2027-01-07" }),
  );
  assert.equal(expandTasks(moved, range).length, 3);
  assert.equal(
    expandTasks(moved, {
      from: "2027-01-07",
      to: "2027-01-08",
      scope: "calendar",
    }).filter((r) => r.day === start).length,
    1,
  );
  assert.equal(
    expandTasks(applyChange(m, change(first, first, "skip")), range).length,
    3,
  );
  assert.equal(
    expandTasks(applyChange(m, change(second, null, "truncate")), range).length,
    1,
  );
  assert.equal(applyChange(m, change(first, null, "delete")), null);
  assert.deepEqual(expandTasks({ ...m, show_in_calendar: false }, range), []);
  assert.equal(widgetTask(first).label, undefined);
});
test("연체는 마감 시각 이후, 날짜만 있으면 현지 자정부터, 완료 우선, DST", () => {
  const midnight = new Date("2026-12-31T15:00:00Z");
  assert(!overdue(m, now));
  assert(overdue(m, midnight));
  assert(!overdue({ ...m, due_time: "23:00" }, now));
  assert(overdue({ ...m, due_time: "22:59" }, now));
  assert(!overdue({ ...m, due_date: null }, midnight));
  assert.equal(
    group({ ...m, completed_at: now.toISOString() }, start, midnight),
    "완료",
  );
  assert(!overdue({ ...m, timezone: "America/New_York" }, midnight));
  assert.ok(
    validateTask({
      ...m,
      due_date: "2026-03-08",
      due_time: "02:30",
      timezone: "America/New_York",
    }),
  );
});
test("목록·하위 항목·메모 검색, 중요 필터·정렬", () => {
  const [a, b] = expandTasks(m, range);
  b.priority = "urgent";
  b.description = "비행기";
  const select = (q, f = "전체") =>
    filterRows(
      [a, b],
      start,
      now,
      [{ id: "personal", name: "여행" }],
      q,
      f,
      sorts[2],
    );
  assert.equal(select("여행")[0], b);
  assert.equal(select("숙소").length, 2);
  assert.deepEqual(select("비행기", "중요"), [b]);
  assert.deepEqual(select("", "예정"), [b]);
});
