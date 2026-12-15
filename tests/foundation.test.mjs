import test from "node:test";
import assert from "node:assert/strict";
import { dateLayout } from "../src/utils/dates.ts";
import { parseMode, modes } from "../src/storage/preferences.ts";
test("저장된 테마와 잘못된 값 복원", () => {
  for (const mode of modes) assert.equal(parseMode(mode), mode);
  for (const invalid of [null, undefined, "Dark", ""])
    assert.equal(parseMode(invalid), "system");
});
test("서울 자정에서 연도와 주간 표시 전환", () => {
  const layout = dateLayout(new Date("2025-12-31T15:00:00Z"), "Asia/Seoul");
  assert.deepEqual([layout.year, layout.month, layout.day], [2026, 1, 1]);
  assert.deepEqual(layout.week, [28, 29, 30, 31, 1, 2, 3]);
});
test("윤년 2월과 월 시작 열", () => {
  const { grid } = dateLayout(new Date("2024-02-10T00:00:00Z"), "Asia/Seoul");
  assert.equal(grid.indexOf(1), 4);
  assert.equal(grid.at(-1), 29);
});
