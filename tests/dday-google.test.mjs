import test from "node:test";
import assert from "node:assert/strict";
import { dayBody, syncDay } from "../supabase/functions/_shared/dday-google.ts";
import { GoogleError } from "../supabase/functions/_shared/google.ts";
import { dayTarget } from "../src/services/google/model.ts";

const day = {
  title: "기념일",
  target_date: "2024-02-29",
  annual: true,
  leap_day_policy: "feb28",
  description: "private",
};
const id = "da123456";
const managed = {
  ...dayBody(day),
  id,
  etag: "v1",
  extendedProperties: { private: { daysDday: id } },
};
test("종일 날짜는 UTC 이동 없이 끝 제외, 연말과 2월 29일 정책 유지", () => {
  const body = dayBody(day);
  assert.equal(body.end.date, "2024-03-01");
  assert.equal(body.description, undefined);
  assert.deepEqual(body.recurrence, [
    "RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1",
  ]);
  assert.deepEqual(dayBody({ ...day, leap_day_policy: "mar01" }).recurrence, [
    "RRULE:FREQ=YEARLY;BYYEARDAY=60",
  ]);
  for (const year of [1999, 2035]) {
    const d = dayBody({ ...day, target_date: year + "-12-31" });
    assert.equal(d.end.date, year + 1 + "-01-01");
    assert.deepEqual(d.recurrence, ["RRULE:FREQ=YEARLY"]);
  }
});
test("기본 대상과 기존 매핑 우선, 읽기 전용 또는 해제한 대상에 다른 캘린더를 대입하지 않음", () => {
  const p = {
    is_primary: true,
    selected: true,
    role: "owner",
    calendar_id: "p",
  };
  const c = { ...p, is_primary: false, calendar_id: "c", role: "writer" };
  const state = { connection: { default_calendar: "c" }, calendars: [p, c] };
  assert.equal(dayTarget(state), c);
  assert.equal(dayTarget(state, { calendar_id: "p" }), p);
  p.selected = false;
  assert.equal(dayTarget(state, { calendar_id: "p" }), undefined);
  c.role = "reader";
  assert.equal(dayTarget(state), undefined);
});
test("응답 유실과 409 재조회 시 같은 이벤트를 사용하고 중복 생성하지 않음", async () => {
  let reads = 0,
    posts = 0;
  const api = async (path, params, options) => {
    if (!options) {
      if (!reads++) throw new GoogleError("missing", 404);
      return managed;
    }
    assert.equal(options.method, "POST");
    posts++;
    assert.equal(JSON.parse(options.body).id, id);
    assert.deepEqual(JSON.parse(options.body).reminders, { useDefault: false });
    throw new GoogleError("conflict", 409);
  };
  await syncDay(api, "primary", id, day);
  await syncDay(api, "primary", id, day);
  assert.equal(posts, 1);
});
test("소유 표시가 없거나 다른 일정은 수정 및 삭제하지 않음", async () => {
  for (const item of [
    { ...managed, extendedProperties: {} },
    { ...managed, id: "different" },
    { ...managed, recurringEventId: "foreign" },
  ]) {
    let writes = 0;
    const api = async (path, params, options) => {
      if (options) writes++;
      return item;
    };
    for (const d of [null, { ...day, title: "변경" }])
      await assert.rejects(syncDay(api, "c", id, d), /conflict/);
    assert.equal(writes, 0);
  }
});
test("연례 해제 PATCH와 DELETE는 ETag 보호, 이미 삭제된 일정 재시도", async () => {
  let item = managed;
  const api = async (path, params, opt) => {
    if (!item) throw new GoogleError("missing", 404);
    if (!opt) return item;
    assert.equal(opt.headers["If-Match"], item.etag);
    if (opt.method === "PATCH")
      return (item = { ...item, ...JSON.parse(opt.body), etag: "v2" });
    assert.equal(opt.method, "DELETE");
    item = null;
    return {};
  };
  await syncDay(api, "c", id, { ...day, annual: false });
  assert.deepEqual(item.recurrence, []);
  await syncDay(api, "c", id, null);
  await syncDay(api, "c", id, null);
  assert.equal(item, null);
});
test("권한 만료와 네트워크 오류는 성공으로 처리하지 않음", async () => {
  for (const error of ["reauth", "network", "permission", "limit"]) {
    const api = async () => {
      throw new GoogleError(error);
    };
    await assert.rejects(syncDay(api, "c", id, day), new RegExp(error));
    await assert.rejects(syncDay(api, "c", id, null), new RegExp(error));
  }
});
