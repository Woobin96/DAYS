import { test } from "node:test";
import assert from "node:assert/strict";
import {
  categoryLabel,
  eventColor,
  nextSchedule,
  summaryValues,
} from "../src/features/today/presentation.ts";
import { getEventsForDate } from "../src/services/dashboard.ts";
import {
  indexRoutine,
  schedules,
  summary,
} from "../src/services/routine/model.ts";
import { progress } from "../src/services/task/logic.ts";
import { light, dark } from "../src/theme/tokens.ts";
import { localClock, greeting } from "../src/utils/dates.ts";

const day = "2027-01-02";
const zone = "Asia/Seoul";
const now = new Date(day + "T12:00:00+09:00");
const tasks = { failed: false, more: false };
const routine = {
  ready: true,
  error: "",
  preview: false,
  total: 0,
  percent: 0,
};

test("HOME 요약은 초기 로딩, 조회 실패, 미리보기, 예정 없음과 실제 0을 구분한다", () => {
  assert.deepEqual(summaryValues({}, tasks, { ...routine, ready: false }), [
    undefined,
    undefined,
    undefined,
  ]);
  assert.deepEqual(
    summaryValues(
      { count: 0, failed: true },
      { ...tasks, failed: true, remaining: 0 },
      { ...routine, error: "offline" },
    ),
    ["조회 실패", "조회 실패", "조회 실패"],
  );
  assert.deepEqual(
    summaryValues({ count: 0 }, { ...tasks, remaining: 0 }, routine),
    [0, 0, "예정 없음"],
  );
  assert.equal(
    summaryValues({}, tasks, { ...routine, preview: true, ready: false })[2],
    "로그인 필요",
  );
  assert.equal(summaryValues({}, tasks, { ...routine, total: 1 })[2], 0);
});

test("HOME은 오늘 마감한 할 일만 집계하고 반복 회차의 완료와 취소를 따른다", () => {
  const due = { day, due_date: day };
  const rows = [
    due,
    { due_date: "2027-01-01" },
    { due_date: day, completed_at: now },
  ];
  const remaining = () => {
    const { total, done } = progress(rows, day);
    return summaryValues({}, { ...tasks, remaining: total - done }, routine)[1];
  };
  assert.equal(remaining(), 1);
  due.completed_at = now;
  assert.equal(remaining(), 0);
  due.completed_at = null;
  assert.equal(remaining(), 1);
});

test("HOME 루틴은 공동 수행 및 부분 수행 비율을 기존 집계에서 그대로 받는다", () => {
  const period = {
    effective: day,
    start_day: day,
    days: schedules.매일,
    goal: 2,
  };
  const record = (pair_id) =>
    indexRoutine({
      pair_id,
      periods: [period],
      logs: [{ day, amount: 2, mine: true, revision: 1 }],
    });
  const tally = summary([record(), record("pair")], day);
  assert.equal(tally.done, 1);
  assert.equal(summaryValues({}, tasks, { ...routine, ...tally })[2], 75);
});

test("HOME 다음 일정은 오늘의 미래 시각만 포함하고 목록 순서를 보존한다", () => {
  const event = (id, hour) => ({
    id,
    startsAt: day + "T" + hour + ":00:00+09:00",
    endsAt: day + "T22:00:00+09:00",
  });
  const allDay = {
    id: "span",
    startsAt: "2027-01-01",
    endsAt: "2027-01-03",
    allDay: true,
  };
  const next = {
    ...event("g", 15),
    google: { color: "#4884AB" },
    sourceName: "Google",
  };
  const rows = [event("late", 18), allDay, event("ongoing", 12), next];
  const today = getEventsForDate(rows, day, zone);
  assert.equal(today.length, 4);
  assert.equal(getEventsForDate(rows, "2027-01-03", zone).length, 0);
  assert.equal(nextSchedule(rows, now, day, day), next);
  assert.equal(rows[0].id, "late");
  assert.equal(nextSchedule(rows, now, day, "2027-01-03"), undefined);
  assert.equal(
    nextSchedule(today, new Date(day + "T18:00:00+09:00"), day, day),
    undefined,
  );
});

test("HOME 다음 일정과 타임라인은 Google 색과 사용자 지정 색을 양쪽 테마에서 사용한다", () => {
  const event = { color: "purple", categoryName: "업무", sourceName: "DAYS" };
  const google = {
    ...event,
    google: { color: "#4285F4" },
    sourceName: "공유 캘린더",
  };
  for (const palette of [light, dark]) {
    assert.equal(eventColor(event, palette), palette.purple);
    assert.equal(eventColor(google, palette), google.google.color);
  }
  assert.equal(categoryLabel(event), "업무");
  assert.equal(categoryLabel(google), google.sourceName);
});

test("HOME 서울 자정 경계와 인사 시간대", () => {
  const at = (stamp) => localClock(new Date(stamp), zone);
  assert.equal(at("2027-01-02T14:59:59Z").date, day);
  assert.equal(at("2027-01-02T15:00:00Z").date, "2027-01-03");
  for (const h of [5, 12, 18, 22])
    assert.notEqual(greeting(h - 1), greeting(h));
});
