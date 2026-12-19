import test from "node:test";
import assert from "node:assert/strict";
import { initialDay } from "../src/services/dday/model.ts";
import {
  calculate,
  calendarDays,
  featured,
  selectCards,
  widgetEntry,
  validate,
  distance,
} from "../src/services/dday/calculate.ts";
import { localClock, shiftDay } from "../src/utils/dates.ts";
const start = "2024-01-01";
const d = { ...initialDay("a", "A", start, "#FF9355"), title: "겨울 여행" };
const couple = {
  ...d,
  calculation_type: "inclusive",
  category: "연애",
  annual: true,
  auto_days: true,
  milestones: [13, 100],
};
test("D-1, 당일, D+1 및 연말", () => {
  assert.deepEqual(
    ["2023-12-31", start, "2024-01-02"].map((t) => calculate(d, t).value),
    ["D-1", "D-Day", "D+1"],
  );
  assert.equal(distance("2024-01-31", "2024-03-01"), 30);
});
test("시작일 포함 및 미포함, 미래 시작일, N일, 주년", () => {
  assert.equal(calculate(couple, start).value, "1일째");
  assert.equal(
    calculate({ ...couple, calculation_type: "elapsed" }, start).value,
    "D+0",
  );
  assert.equal(calculate(couple, "2023-12-31").value, "D-1");
  assert.equal(calculate(couple, "2024-04-09").value, "100일째");
  for (const n of [7, 13, 30, 50, 100, 150, 200, 1000, 2000, 3000, 3400]) {
    const day = shiftDay(start, n - 1);
    assert.equal(
      calculate(couple, day).today.label,
      n.toLocaleString("ko-KR") + "일",
    );
    assert.equal(calendarDays([couple], day, shiftDay(day, 1))[day].length, 1);
  }
  for (const n of [1, 2])
    assert.equal(
      calculate(couple, 2024 + n + "-01-01").today.label,
      n + "주년",
    );
});
test("연례 생일의 다음 발생일 및 윤일 정책", () => {
  const birthday = {
    ...d,
    category: "생일",
    target_date: "2020-02-29",
    annual: true,
  };
  assert.equal(calculate(birthday, "2025-02-28").value, "D-Day");
  assert.equal(
    calculate({ ...birthday, leap_day_policy: "mar01" }, "2025-02-28").value,
    "D-1",
  );
  assert.equal(calculate(birthday, "2028-02-28").value, "D-1");
  assert.equal(calculate(birthday, "2025-03-01").next.date, "2026-02-28");
});
test("서울 자정과 DST 전후 달력 날짜", () => {
  const now = new Date("2024-03-10T15:00:00Z");
  assert.equal(localClock(now, "Asia/Seoul").date, "2024-03-11");
  assert.equal(localClock(now, "America/New_York").date, "2024-03-10");
  assert.equal(distance("2024-03-10", "2024-03-11"), 1);
});
test("진행률, 대표 우선순위, 숨김, 필터, 개인정보 최소화", () => {
  const future = calculate(
    { ...d, target_date: "2024-01-11", start_date: start, is_pinned: true },
    "2024-01-06",
  );
  assert.equal(future.progress, 0.5);
  const day = calculate(d, start);
  assert.equal(day.progress, undefined);
  const hero = calculate({ ...couple, is_featured: true }, start);
  assert.equal(featured([future, hero, day], start), hero);
  assert.equal(featured([day, future], start), future);
  assert.equal(featured([day], "2024-01-01"), day);
  assert.equal(featured([calculate(d, "2025-01-01")], "2025-01-01"), null);
  assert.equal(
    selectCards(
      [calculate({ ...d, calculation_type: "elapsed" }, "2025-01-01")],
      "2025-01-01",
      "",
      "지나간",
      "이름순",
    ).length,
    0,
  );
  assert.deepEqual(
    selectCards([hero, day], start, "연애", "기념일", "이름순"),
    [hero],
  );
  assert.deepEqual(
    calendarDays([{ ...couple, show_in_calendar: false }], start, "2025-02-01"),
    {},
  );
  assert.equal(widgetEntry(hero, false).label, undefined);
});
test("입력 오류와 중복 기념일 차단", () => {
  assert.equal(validate(couple), undefined);
  for (const bad of [
    { title: " " },
    { target_date: "2023-02-29" },
    { milestones: [0] },
    { milestones: [1, 1] },
    { milestones: [1.5] },
    { start_date: start },
    { description: "a".repeat(2001) },
  ])
    assert.ok(validate({ ...d, ...bad }));
});
test("연례 디데이는 다음 발생일 순으로 정렬하고 유효한 마지막 해를 처리한다", () => {
  const today = "2026-12-31";
  const january = calculate(
    { ...d, target_date: "2000-01-01", annual: true },
    today,
  );
  const february = calculate(
    { ...d, id: "b", target_date: "2026-02-01", annual: true },
    today,
  );
  assert.equal(
    selectCards([february, january], today, "", "다가오는", "가까운 날짜순")[0],
    january,
  );
  assert.equal(
    selectCards([january, february], today, "", "다가오는", "먼 날짜순")[0],
    february,
  );
  assert.equal(
    calculate({ ...couple, target_date: "9999-12-31" }, today).next.date,
    "9999-12-31",
  );
  assert.equal(
    calculate({ ...couple, target_date: "9999-12-31" }, "9999-12-31").next,
    undefined,
  );
});
test("자동일과 주년이 같은 날이면 한 항목으로 표시하며 진행률은 구간 내로 제한한다", () => {
  const overlap = { ...couple, milestones: [367] };
  const marks = calendarDays([overlap], "2025-01-01", "2025-01-02");
  assert.equal(marks["2025-01-01"].length, 1);
  assert.match(marks["2025-01-01"][0].mark.label, /1주년.*367일/);
  assert.equal(
    calculate({ ...d, start_date: "2023-12-01" }, "2023-11-29").progress,
    0,
  );
  assert.equal(
    calculate({ ...d, start_date: "2023-12-01" }, "2024-01-03").progress,
    1,
  );
});
