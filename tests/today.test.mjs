import { initialDay } from "../src/services/dday/model.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  localClock,
  greeting,
  shiftDay,
  weekOf,
  validDay,
  dateLabel,
} from "../src/utils/dates.ts";
import {
  getEventsForDate,
  getTasksForDate,
  getUpcomingEvents,
  getFeaturedDday,
  completion,
  dashboardReader,
} from "../src/services/dashboard.ts";

const zone = "Asia/Seoul";
const today = "2026-12-31";
test("Calendar 저장소와 Today가 변경 및 삭제를 공유하고 다른 사용자를 제외한다", async () => {
  const row = {
    ...event("saved", today, "2027-01-02", true),
    sourceName: "DAYS",
  };
  let persisted = [row, { ...row, userId: "B" }];
  const calls = [];
  const reader = dashboardReader("A", zone, undefined, async (from, to) => {
    calls.push([from, to]);
    return persisted;
  });
  assert.equal(reader.connected, true);
  assert.deepEqual((await reader.week(today)).byDate[today], [row]);
  persisted = [{ ...row, title: "수정" }];
  assert.equal((await reader.upcoming("2026-12-30"))[0].title, "수정");
  assert.deepEqual(calls, [
    [today, "2027-01-07"],
    [today, "2027-01-07"],
  ]);
  persisted = [];
  assert.deepEqual((await reader.week(today)).byDate[today], []);
});
const event = (id, startsAt, endsAt, allDay = false) => ({
  id,
  userId: "A",
  sourceId: "personal",
  title: id,
  zone,
  startsAt,
  endsAt,
  allDay,
  revision: 1,
});
test("서울 자정 및 인사말 경계", () => {
  assert.deepEqual(localClock(new Date("2026-12-31T15:00:00Z"), zone), {
    date: "2027-01-01",
    hour: 0,
    time: "00:00",
  });
  assert.equal(
    localClock(new Date("2026-12-31T15:00:00Z"), "America/New_York").date,
    today,
  );
  assert.equal(dateLabel(today, true), "2026년 12월 31일 목요일");
  for (const [hours, label] of [
    [[5, 11], "좋은 아침이에요."],
    [[12, 17], "오늘도 좋은 하루."],
    [[18, 21], "편안한 저녁 보내세요."],
    [[22, 0, 4], "오늘 하루도 수고했어요."],
  ]) {
    for (const hour of hours) assert.equal(greeting(hour), label);
  }
});
test("윤년, 월 경계, 월요일·일요일 시작과 연말 주간 이동", () => {
  assert.equal(shiftDay("2024-03-01", -1), "2024-02-29");
  assert.equal(shiftDay("2025-02-28", 1), "2025-03-01");
  assert.equal(weekOf("2027-01-03")[0], "2026-12-28");
  assert.equal(weekOf(today).at(-1), "2027-01-03");
  assert.equal(weekOf(shiftDay(today, 7))[0], "2027-01-04");
  assert.equal(weekOf(today, 0)[0], "2026-12-27");
  assert.equal(validDay("2025-02-29"), false);
  assert.equal(validDay("2024-02-29"), true);
  assert.equal(validDay(["2024-02-29"]), false);
});
test("종일 우선, 다일 일정, 자정 종료 배제와 시간순 정렬", () => {
  const items = [
    event("late", "2026-12-31T10:00Z", "2026-12-31T15:01Z"),
    event("end", "2026-12-30T14:00Z", "2026-12-30T15:00Z"),
    event("early", "2026-12-30T23:00Z", "2026-12-31T00:00Z"),
    event("days", "2026-12-30", "2027-01-01", true),
    event("invalid", "2026-12-30", "2026-12-29", true),
  ];
  assert.deepEqual(
    getEventsForDate(items, today, zone).map((e) => e.id),
    ["days", "early", "late"],
  );
  assert.deepEqual(
    getEventsForDate(items, "2027-01-01", zone).map((e) => e.id),
    ["late"],
  );
});
test("다음 7일 안에 시작하는 일정만 최대 3개", () => {
  const items = [8, 7, 3, 0, -1, 1].map((n) =>
    event(String(n), shiftDay(today, n), shiftDay(today, n + 3), true),
  );
  assert.deepEqual(
    getUpcomingEvents(items, today, zone).map((e) => e.id),
    ["1", "3", "7"],
  );
  items.push(event("midnight", "2026-12-31T15:00Z", "2026-12-31T17:00Z"));
  assert.deepEqual(
    getUpcomingEvents(items, today, zone).map((e) => e.id),
    ["1", "midnight", "3"],
  );
});
test("대표 디데이 고정 우선, 가장 가까운 날짜, 빈 상태", () => {
  const past = initialDay("past", "A", "2026-01-01", "#FF9355");
  const future = initialDay("future", "A", "2027-01-03", "#FF9355");
  assert.equal(getFeaturedDday([past], today), null);
  assert.equal(
    getFeaturedDday(
      [past, future, { ...future, target_date: "2027-02-03" }],
      today,
    ).item,
    future,
  );
  assert.equal(
    getFeaturedDday([future, { ...past, is_pinned: true }], today).item.id,
    past.id,
  );
  assert.equal(
    getFeaturedDday([{ ...past, target_date: today }], today).item.target_date,
    today,
  );
});
test("할 일의 날짜, 마감 시각과 0건 완료율", () => {
  const items = [
    { completed: true, localDate: today },
    { completed: false, dueAt: "2026-12-30T15:00Z" },
    { completed: true, dueAt: "2026-12-31T15:00Z" },
  ];
  assert.deepEqual(completion(getTasksForDate(items, today, zone)), {
    count: 1,
    total: 2,
    percent: 50,
  });
  assert.deepEqual(completion([]), { count: 0, total: 0, percent: 0 });
});
test("계정 격리, 삭제 제외, 미연결 상태", async () => {
  const own = event("mine", today, "2027-01-01", true);
  const reader = dashboardReader("A", zone, {
    events: [own, { ...own, userId: "B" }, { ...own, deletedAt: today }],
    sources: [{ userId: "A", id: "personal" }],
    tasks: [{ userId: "B", localDate: today }],
    ddays: [initialDay("b", "B", today, "#FF9355")],
  });
  assert.equal((await reader.week(weekOf(today)[0])).byDate[today].length, 1);
  assert.deepEqual(await reader.tasks(today), []);
  assert.equal(await reader.featured(today), null);
  const empty = dashboardReader("A", zone);
  assert.deepEqual(await empty.upcoming(today), []);
  assert.equal(empty.connected, false);
});
