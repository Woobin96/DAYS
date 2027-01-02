import test from "node:test";
import assert from "node:assert/strict";
import {
  defaults,
  plan,
  quiet,
  channel,
} from "../supabase/functions/_shared/plan.ts";
const p = { ...defaults, enabled: true };
const event = { start_at: "2026-12-17T01:00:00Z", timezone: p.zone };
const row = {
  kind: "calendar",
  source: "id",
  calendar_id: "",
  clock: "09:00",
  offsets: [0, 10],
  item: event,
};
const at = (r, prefs = p, start = "2026-12-16", days = 8) =>
  plan([r], prefs, Date.parse(start), Date.parse(start) + days * 86400000);
test("calendar ordering, deduplication and exclusive time window", () => {
  assert.deepEqual(
    at({ ...row, offsets: [10, 0, 10] }).map((x) => x.scheduled_at),
    ["2026-12-17T00:50:00.000Z", "2026-12-17T01:00:00.000Z"],
  );
  assert.equal(at(row, { ...defaults, enabled: false }).length, 0);
  assert.equal(at(row, { ...p, calendar: false }).length, 0);
  assert.equal(at(row, p, event.start_at).length, 1);
  assert.equal(at({ ...row, changed: "2026-12-17T01:01Z" }).length, 0);
});
test("recurring calendar exceptions and cutoff", () => {
  const item = {
    ...event,
    recurrence_rule: "FREQ=DAILY;COUNT=4",
    exceptions: [{ original_day: "2026-12-18", cancelled: true }],
    cutoff: "2026-12-20",
  };
  assert.deepEqual(
    at({ ...row, item, offsets: [0] }).map((x) => x.day),
    ["2026-12-17", "2026-12-19"],
  );
});
test("task completion, restore, importance and recurrence", () => {
  const item = {
    timezone: p.zone,
    due_date: "2026-12-17",
    priority: "high",
    recurrence_rule: { kind: "weekly", interval: 1, count: 2 },
  };
  const r = { ...row, kind: "task", item, offsets: [0] };
  assert.equal(
    at({ ...r, item: { ...item, completed_at: "2026-12-17" } }).length,
    0,
  );
  assert.match(at(r)[0].detail, /중요/);
  assert.equal(at(r, p, "2026-12-16", 30).length, 2);
});
test("생일 윤일 정책과 MY 시간 우선, 과거 개별 D-1·지정일 무시", () => {
  const r = {
    ...row,
    kind: "dday",
    annual: true,
    offsets: [0, 1440],
    custom_day: "2026-02-27",
    item: {
      category: "생일",
      target_date: "2024-02-29",
      leap_day_policy: "mar01",
    },
  };
  assert.deepEqual(
    at(r, p, "2026-02-26").map((x) => x.scheduled_at.slice(0, 16)),
    ["2026-02-28T21:00"],
  );
});
test("Google all-day, cancellation, quiet hours and channels", () => {
  const r = { ...row, kind: "google", item: { start: { date: "2026-12-17" } } };
  assert.equal(at(r)[1].scheduled_at, "2026-12-17T00:00:00.000Z");
  assert.equal(
    at({ ...r, item: { ...r.item, status: "cancelled" } }).length,
    0,
  );
  assert.deepEqual(
    ["22:00", "06:59", "07:00"].map((t) => quiet({ ...p, quiet: true }, t)),
    [true, true, false],
  );
  assert.notEqual(channel(p), channel({ ...p, sound: false }));
});
test("daily local hour survives DST", () => {
  const item = {
    timezone: "America/New_York",
    start_at: "2026-03-07T14:00Z",
    recurrence_rule: "FREQ=DAILY;COUNT=2",
  };
  assert.deepEqual(
    at({ ...row, item, offsets: [0] }, p, "2026-03-07").map((x) =>
      x.scheduled_at.slice(11, 16),
    ),
    ["14:00", "13:00"],
  );
});
test("moved task opens the new date and suppresses completed exceptions", () => {
  const item = {
    timezone: p.zone,
    due_date: "2026-12-17",
    recurrence_rule: { kind: "daily", interval: 1, count: 2 },
    exceptions: [
      { original_date: "2026-12-17", due_date: "2026-12-20", timezone: p.zone },
      {
        original_date: "2026-12-18",
        due_date: "2026-12-18",
        timezone: p.zone,
        completed_at: "2026-12-17",
      },
    ],
  };
  assert.deepEqual(
    at({ ...row, kind: "task", item, offsets: [0] }).map((x) => x.day),
    ["2026-12-20"],
  );
});
test("반복 알림을 꺼도 단일 일정은 유지하고 모든 반복 유형을 제외", () => {
  const settings = { ...p, repeating: false };
  assert.equal(at(row, settings).length, 2);
  for (const r of [
    { ...row, item: { ...event, recurrence_rule: "FREQ=DAILY" } },
    {
      ...row,
      kind: "task",
      item: {
        due_date: "2026-12-17",
        timezone: p.zone,
        recurrence_rule: { kind: "daily", interval: 1 },
      },
    },
    {
      ...row,
      kind: "google",
      item: { start: { date: "2026-12-17" }, recurringEventId: "master" },
    },
    {
      ...row,
      kind: "dday",
      annual: true,
      item: { category: "생일", target_date: "2025-12-17" },
      offsets: [0],
    },
  ]) {
    assert(at(r).length > 0);
    assert.equal(at(r, settings).length, 0);
  }
});
test("기본 시각으로 만든 종일 규칙과 별도 시간, 야간 방해 금지 경계", () => {
  const settings = { ...p, default_clock: "06:30", quiet: true };
  const allDay = {
    ...row,
    offsets: [0],
    clock: settings.default_clock,
    item: { timezone: p.zone, all_day: true, start_date: "2026-12-17" },
  };
  assert.equal(at(allDay, settings).length, 0);
  assert.equal(
    at({ ...allDay, clock: "07:00" }, settings)[0].scheduled_at,
    "2026-12-16T22:00:00.000Z",
  );
});
test("서울 당일 09시 기본값, Google 끄기 및 명시적 알림 없음", () => {
  const prefs = { ...p, default_clock: "09:00" };
  const all = {
    ...row,
    clock: prefs.default_clock,
    offsets: [0],
    kind: "google",
    item: { start: { date: "2026-12-17" } },
  };
  assert.deepEqual(
    at(all, prefs).map((n) => n.scheduled_at),
    ["2026-12-17T00:00:00.000Z"],
  );
  assert.deepEqual(at(all, { ...prefs, google: false }), []);
  assert.deepEqual(at({ ...all, offsets: [] }, prefs), []);
  assert.deepEqual(at({ ...all, changed: "2026-12-17T00:01:00Z" }, prefs), []);
  const local = {
    ...all,
    kind: "calendar",
    item: {
      all_day: true,
      start_date: "2026-12-17",
      timezone: "America/New_York",
    },
  };
  assert.equal(at(local, prefs)[0].scheduled_at, "2026-12-17T00:00:00.000Z");
});
import { shouldAsk, delivery } from "../src/services/notifications/policy.ts";
test("first prompt: Android 13 SDK denied ambiguity, old installs, iOS and web", () => {
  assert.equal(shouldAsk("android", 33, "denied", true, false, false), true);
  assert.equal(shouldAsk("android", 34, "denied", true, false, true), false);
  assert.equal(shouldAsk("android", 32, "undetermined", true, false), false);
  for (const platform of ["android", "ios"]) {
    assert.equal(shouldAsk(platform, 35, "undetermined", true, false), true);
    assert.equal(shouldAsk(platform, 35, "undetermined", true, true), false);
    assert.equal(shouldAsk(platform, 35, "undetermined", false, false), false);
    assert.equal(shouldAsk(platform, 35, "granted", true, false), false);
  }
  assert.equal(shouldAsk("ios", 18, "denied", true, false), false);
  assert.equal(shouldAsk("web", 35, "undetermined", true, false), false);
  assert.equal(delivery(true, "limited", false), "push");
  assert.equal(delivery(true, "granted", true), "local");
  assert.equal(delivery(true, "denied", false), "off");
  assert.equal(delivery(false, "granted", false), "off");
});
test("dispatch uses actual time, current title, settings and privacy", () => {
  const start = Date.parse(event.start_at);
  const source = { ...row, item: { ...event, title: "팀 주간 회의 ✨" } };
  const send = (prefs, when) =>
    plan([source], prefs, start - 600000, start + 1, when);
  assert.equal(defaults.enabled, true);
  assert.equal(
    send(p, start - 600000)[0].detail,
    "오전 10:00 · 10분 후 시작해요.",
  );
  assert.equal(
    send(p, start - 486000)[0].detail,
    "오전 10:00 · 9분 후 시작해요.",
  );
  assert.equal(send(p, start)[1].detail, "지금 시작할 시간이에요.");
  assert.equal(send(p, start)[1].title, "팀 주간 회의 ✨");
  source.item.title = "변경된 제목";
  assert.equal(send(p, start)[0].title, "변경된 제목");
  assert.equal(send({ ...p, hide_content: true }, start)[0].title, "DAYS");
  assert.equal(
    send({ ...p, zone: "UTC" }, start - 600000)[0].detail,
    "오전 1:00 · 10분 후 시작해요.",
  );
  assert.equal(at({ ...source, offsets: [] }).length, 0);
  assert.equal(
    at({ ...source, item: { ...source.item, cancelled: true } }).length,
    0,
  );
  assert.equal(
    at({
      ...source,
      offsets: [10],
      changed: new Date(start - 300000).toISOString(),
    }).length,
    0,
  );
});
test("multi-day and Google payloads have one start, no cancelled rows", () => {
  for (const r of [
    {
      ...row,
      item: {
        all_day: true,
        start_date: "2026-12-17",
        end_date: "2026-12-21",
        title: "건강검진",
      },
    },
    {
      ...row,
      kind: "google",
      item: { summary: "건강검진", start: { date: "2026-12-17" } },
    },
  ]) {
    const result = at({ ...r, offsets: [0] });
    assert.equal(result.length, 1);
    assert.equal(result[0].title, "건강검진");
    assert.equal(result[0].detail, "오늘 예정된 종일 일정이에요.");
  }
});
