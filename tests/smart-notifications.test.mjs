import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { plan, defaults } from "../supabase/functions/_shared/plan.ts";
import {
  hasEmoji,
  message,
  packet,
  variants,
  testMessage,
} from "../supabase/functions/_shared/push.ts";
import {
  friendArtwork,
  bundledOrigin,
} from "../supabase/functions/_shared/friends-push.ts";
import { calendarDays } from "../src/services/dday/calculate.ts";

const base = {
  target_date: "2024-01-01",
  title: "둘이서",
  category: "연애",
  calculation_type: "inclusive",
  auto_days: true,
  annual: true,
  milestones: [],
  show_in_calendar: true,
};
const row = {
  kind: "dday",
  source: "a",
  calendar_id: "",
  item: base,
  clock: "13:10",
  offsets: [0],
};
const range = (rows = [row], p = {}, from = "2023-12-31", to = "2026-01-02") =>
  plan(rows, { ...defaults, ...p }, Date.parse(from), Date.parse(to));

test("DD-001/002/003/004: automatic single occurrence, no per-item editor, old OFF stays off", () => {
  const ui = readFileSync("src/features/dday/Dialog.tsx", "utf8");
  assert.doesNotMatch(ui, /useRule|reminder\.|notification_rules/);
  assert.match(ui, /toast\.success/);
  const plain = {
    ...row,
    item: { ...base, category: "여행", calculation_type: "down" },
  };
  const due = range([plain]);
  assert.equal(due.length, 1);
  assert.equal(due[0].scheduled_at, "2023-12-31T21:00:00.000Z");
  assert.equal(due[0].detail, "D-Day");
  assert.deepEqual(range([{ ...plain, offsets: [] }]), []);
  assert.equal(
    range([{ ...plain, offsets: [], custom_day: "2025-05-08" }])[0].day,
    "2024-01-01",
  );
});

test("DD-005/015: birthdays never get day counts, leap policy survives year boundaries", () => {
  for (const [leap_day_policy, expected] of [
    ["feb28", "2025-02-28"],
    ["mar01", "2025-03-01"],
  ]) {
    const birthday = {
      ...row,
      item: {
        ...base,
        target_date: "2024-02-29",
        category: "생일",
        annual: false,
        leap_day_policy,
      },
    };
    assert.deepEqual(
      range([birthday]).map((n) => n.day),
      ["2024-02-29", expected],
    );
    assert.equal(
      range([birthday], {}, "2028-02-27", "2028-03-02")[0].day,
      "2028-02-29",
    );
  }
});

test("DD-006..009: all hundreds and years agree with the card, no 7/30/50/150 reminders", () => {
  const due = range();
  assert.deepEqual(
    due.map((n) => n.detail),
    [
      "기념일",
      "100일 기념일",
      "200일 기념일",
      "300일 기념일",
      "1주년",
      "400일 기념일",
      "500일 기념일",
      "600일 기념일",
      "700일 기념일",
      "2주년",
    ],
  );
  const calendar = calendarDays([base], "2024-01-01", "2026-01-02");
  for (const n of due) assert.ok(calendar[n.day]);
  assert.equal(due[1].day, "2024-04-09");
  assert.equal(
    range([{ ...row, item: { ...base, calculation_type: "elapsed" } }])[1].day,
    "2024-04-10",
  );
  assert.ok(
    range([row], {}, "2026-12-01", "2027-03-01").some(
      (n) => n.detail === "1100일 기념일",
    ),
  );
  assert.equal(range([row], { repeating: false }).length, 1);
});

test("DD-010..016: independent zones, edit, deletion, cutoff, privacy, quiet hours and controls", () => {
  const shared = { ...row, calendar_id: "our:pair" };
  const first = (prefs) => range([shared], prefs)[0].scheduled_at;
  assert.equal(
    first({ default_clock: "07:30:00" }),
    "2023-12-31T22:30:00.000Z",
  );
  assert.equal(first({ zone: "America/New_York" }), "2024-01-01T11:00:00.000Z");
  assert.equal(
    range([shared], { zone: "America/New_York" })[1].scheduled_at,
    "2024-04-09T10:00:00.000Z",
  );
  assert.equal(
    range([{ ...row, item: { ...base, target_date: "2024-01-05" } }])[0].day,
    "2024-01-05",
  );
  assert.deepEqual(range([]), []);
  const midnight = Date.parse("2024-01-01T15:01Z");
  assert.deepEqual(
    plan(
      [row],
      { ...defaults, default_clock: "23:59" },
      midnight - 600000,
      midnight,
      midnight,
    ),
    [],
  );
  assert.deepEqual(range([{ ...row, changed: "2026-01-02" }]), []);
  for (const p of [{ enabled: false }, { quiet: true }, { dday: false }])
    assert.deepEqual(range([shared], p), []);
  assert.equal(range([row], { hide_content: true })[0].title, "DAYS");
});

test("PUSH-020: same anniversary collisions collapse, unrelated sources survive", () => {
  // Find an inclusive hundred that coincides with the annual date.
  const records = range(
    [row, row, { ...row, source: "b" }],
    {},
    "2024-01-01",
    "2150-01-01",
  );
  const collision = records.find(
    (n) =>
      n.detail.endsWith("주년") &&
      ((Date.parse(n.day) - Date.parse(base.target_date)) / 86400000 + 1) %
        100 ===
        0,
  );
  assert.ok(collision);
  assert.deepEqual(
    records.filter((n) => n.day === collision.day).map((n) => n.source),
    ["a", "b"],
  );
});

test("11 push types, UTF-8, existing emoji, title preservation and privacy", () => {
  const n = {
    kind: "calendar",
    source: "a",
    calendar_id: "",
    title: "정기 회의",
    detail: "오전 10시",
  };
  for (const [category, emoji] of [
    ["기타", "📅"],
    ["trip", "✈️"],
    ["병원", "🏥"],
    ["청약", "🏠"],
    ["업무", "💼"],
  ])
    for (const kind of ["calendar", "google"])
      assert.equal(
        message({ ...n, kind }, false, category).title,
        emoji + " 정기 회의",
      );
  for (const [fields, emoji] of [
    [{ kind: "dday", detail: "D-Day" }, "⏳"],
    [{ kind: "dday", detail: "생일" }, "🎂"],
    [{ kind: "dday", detail: "200일 기념일" }, "🎉"],
    [{ kind: "dday", detail: "2주년", calendar_id: "our:a" }, "💛"],
    [{ kind: "task" }, "📝"],
    [{ kind: "task", source: "routine:x" }, "🔔"],
  ]) {
    const text = message({ ...n, ...fields }, false);
    assert.ok(text.title.startsWith(emoji));
    assert.ok(text.body.includes(n.title));
    assert.deepEqual(
      JSON.parse(Buffer.from(JSON.stringify(text)).toString("utf8")),
      text,
    );
    assert.deepEqual(message({ ...n, ...fields }, true), {
      title: "DAYS",
      body: "알림이 있습니다.",
    });
  }
  for (const title of ["휴가 ✨", "🇰🇷 여행", "1️⃣ 일정", "🏠 집"])
    assert.equal(message({ ...n, title }, false).title, title);
  assert.equal(hasEmoji("회의 123"), false);
});

test("pinned PUBLIC image, masked test variants and text fallback", async () => {
  const image = await friendArtwork("owner", true, bundledOrigin, async () => ({
    id: "owner",
    character_enabled: true,
    character_id: "ghosty",
  }));
  assert.equal(
    image.richContent.image,
    bundledOrigin + "/friends-push/v1/ghosty.png",
  );
  for (const variant of variants) {
    const text = testMessage(variant, "test");
    assert.equal(hasEmoji(text.title), !["text", "friend"].includes(variant));
    const data = { test: "remote" };
    const base = packet(defaults, "fixture", text, data);
    const { mutableContent, richContent, ...rest } = packet(
      defaults,
      "fixture",
      text,
      data,
      image,
    );
    assert.deepEqual(rest, base);
  }
});
