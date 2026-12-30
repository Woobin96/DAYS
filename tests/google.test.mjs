import test from "node:test";
import assert from "node:assert/strict";
import {
  classify,
  GoogleError,
  pages,
  calendars,
  project,
  instances,
  eventBody,
  synchronize,
  eventPath,
  writable,
} from "../supabase/functions/_shared/google.ts";
import {
  merge,
  sourceFilter,
  occurrence,
  reason,
} from "../src/services/google/model.ts";
const day = "2028-02-29";
const e = {
  id: "one",
  etag: '"v1"',
  summary: "하루",
  start: { date: day },
  end: { date: "2028-03-01" },
};
const input = {
  title: e.summary,
  allDay: true,
  startsAt: day,
  endsAt: e.end.date,
  zone: "Asia/Seoul",
};
const cal = {
  calendar_id: "a+b/c",
  name: "시험",
  role: "writer",
  selected: true,
  zone: input.zone,
};
const window = { start: day, end: "2028-03-02" };
test("Google Calendar list pages, permissions and escaped paths", async () => {
  const rows = await calendars(async (_, query) =>
    query.pageToken
      ? { items: [{ id: "b", accessRole: "reader" }] }
      : {
          items: [{ id: "a", primary: true, accessRole: "owner" }],
          nextPageToken: "next",
        },
  );
  assert.deepEqual(
    rows.map((c) => [c.primary, writable(c.role)]),
    [
      [true, true],
      [false, false],
    ],
  );
  assert.equal(
    eventPath(cal.calendar_id, e.id),
    "/calendars/a%2Bb%2Fc/events/one",
  );
  await assert.rejects(
    pages(async () => ({ nextPageToken: "cycle" }), "/", {}),
    /large/,
  );
});
test("All-day dates keep exclusive end across leap day and year boundary", () => {
  assert.equal(project(e).last, day);
  const span = project({
    ...e,
    start: { date: "2027-12-31" },
    end: { date: "2028-01-03" },
    attendees: [{}],
  });
  assert.equal(span.first, "2027-12-31");
  assert.equal(span.last, "2028-01-02");
  assert.ok(!("attendees" in span));
  assert.deepEqual(eventBody(input).start, { date: day });
  assert.throws(() => eventBody({ ...input, endsAt: day }), /invalid/);
});
test("New York DST transition and midnight retain exact instants, partial patch leaves other fields alone", () => {
  const zone = "America/New_York",
    start = { dateTime: "2026-03-08T01:30:00-05:00", timeZone: zone },
    end = { dateTime: "2026-03-08T03:30:00-04:00", timeZone: zone };
  const base = {
    ...e,
    start,
    end,
    recurrence: ["RRULE:FREQ=MONTHLY;BYSETPOS=-1;BYDAY=FR"],
  };
  const row = occurrence("u", cal, project(base));
  assert.ok(row.google.custom);
  assert.equal(Date.parse(row.endsAt) - Date.parse(row.startsAt), 3600000);
  assert.deepEqual(
    eventBody(
      { ...row, title: "수정", startsAt: "2026-03-08T06:30:00Z" },
      base,
    ),
    { summary: "수정" },
  );
  assert.deepEqual(
    eventBody({ ...row, endsAt: "2026-03-09T00:00:00-04:00" }, base).end,
    { dateTime: "2026-03-09T00:00:00-04:00", timeZone: zone },
  );
  assert.deepEqual(
    eventBody({ ...input, title: "(제목 없음)" }, { ...e, summary: undefined }),
    {},
  );
});
test("Recurring master, exception and deleted instance retain distinct identities", async () => {
  const original = {
    ...e,
    recurringEventId: "series",
    originalStartTime: { date: "2028-02-28" },
  };
  const rows = await instances(
    async () => ({
      items: [
        original,
        { ...original, id: "moved" },
        { ...e, status: "cancelled" },
        { ...e, id: "unrelated" },
      ],
    }),
    "test",
    window,
  );
  assert.deepEqual(
    rows.map((r) => r.id),
    ["moved", "unrelated"],
  );
  assert.equal(rows[0].original, "2028-02-28");
  for (const rule of [
    "FREQ=DAILY;COUNT=2",
    "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE",
    "FREQ=MONTHLY;UNTIL=20281231",
    "FREQ=YEARLY",
  ])
    assert.deepEqual(eventBody({ ...input, rule }).recurrence, [
      "RRULE:" + rule,
    ]);
  assert.throws(
    () => eventBody({ ...input, rule: "FREQ=DAILY\nX:1" }),
    /unsupported/,
  );
});
test("Filters use explicit links and calendar identity, never title or date", () => {
  const a = occurrence("u", cal, project(e)),
    b = occurrence(
      "u",
      { ...cal, calendar_id: "b", role: "reader" },
      project(e),
    );
  assert.ok(b.google.readOnly);
  const local = { id: "local", master: { id: "local" }, title: e.summary };
  const rows = merge(
    [local],
    [a, a, b],
    [{ local_id: "local", calendar_id: cal.calendar_id, event_id: e.id }],
  );
  assert.deepEqual(sourceFilter(rows, "전체"), [a, b]);
  assert.equal(sourceFilter(rows, "DAYS")[0].id, "local");
  assert.equal(sourceFilter(merge([local], [], []), "전체").length, 1);
  assert.equal(sourceFilter(rows, "D-Day").length, 0);
});
test("Only the final page advances a cursor. No range with syncToken, deleted events refresh projection", async () => {
  const previous = await synchronize(
    async (_, p) =>
      p.singleEvents === "true" ? { items: [e] } : { nextSyncToken: "first" },
    "a",
    day,
  );
  assert.equal(previous.rows.length, 1);
  const calls = [];
  const next = await synchronize(
    async (_, p) => {
      calls.push(p);
      if (p.singleEvents === "true") return { items: [] };
      assert.equal(p.syncToken, "first");
      assert.ok(!p.timeMin && !p.timeMax && !p.orderBy);
      return p.pageToken
        ? { nextSyncToken: "last" }
        : { items: [{ id: e.id, status: "cancelled" }], nextPageToken: "page" };
    },
    "a",
    day,
    previous,
  );
  assert.equal(calls.length, 3);
  assert.equal(next.cursor, "last");
  assert.deepEqual(next.rows, []);
  assert.equal(
    (
      await synchronize(
        async () => ({ nextSyncToken: "unchanged" }),
        "a",
        day,
        next,
      )
    ).rows,
    undefined,
  );
});
test("410 rebuilds one bounded projection. Incomplete pages fail without mutating previous state", async () => {
  const prev = { start: "2027-12-01", end: "2029-03-01", cursor: "old" };
  const rebuilt = await synchronize(
    async (_, p) => {
      if (p.syncToken) throw new GoogleError("gone", 410);
      assert.ok(p.timeMin && p.timeMax);
      return p.singleEvents === "true"
        ? { items: [e] }
        : { nextSyncToken: "new" };
    },
    "a",
    day,
    prev,
  );
  assert.equal(rebuilt.rows.length, 1);
  await assert.rejects(
    synchronize(
      async (_, p) => {
        if (p.pageToken) throw new GoogleError("network");
        return { nextPageToken: "two" };
      },
      "a",
      day,
      prev,
    ),
    /network/,
  );
  await assert.rejects(
    synchronize(async () => ({}), "a", day, prev),
    /incomplete/,
  );
  assert.equal(prev.cursor, "old");
});
test("Calendar failure classes and safe error text", () => {
  assert.deepEqual(
    [400, 401, 403, 404, 409, 410, 412, 429, 503].map((s) => classify(s)),
    [
      "invalid",
      "reauth",
      "permission",
      "missing",
      "conflict",
      "gone",
      "conflict",
      "limit",
      "upstream",
    ],
  );
  assert.equal(classify(403, "userRateLimitExceeded"), "limit");
  assert.equal(reason(Error("not a safe message")), "network");
});

test("TC_GOOGLE_011: second-page faults leave the previous cursor intact and retry both sources independently", async () => {
  const day = "2026-12-30";
  const good = { id: "fixture", etag: "v1", start: { date: day }, end: { date: "2026-12-31" } };
  for (const [kind, status] of [["limit", 429], ["upstream", 503], ["network", 0]]) {
    const previous = { start: "2026-12-01", end: "2027-12-31", cursor: "old" };
    const before = { ...previous };
    let broken = true;
    let reads = 0;
    const api = async (path, params) => {
      if (params.singleEvents === "true") return { items: [good] };
      if (!params.pageToken) return { items: [{ id: "fixture" }], nextPageToken: "p2" };
      if (path.includes("/B/") && broken) {
        reads++;
        throw new GoogleError(kind, status);
      }
      return { items: [], nextSyncToken: "final" };
    };
    const [a,b] = await Promise.allSettled(["A","B"].map(id => synchronize(api, id, day, previous)));
    assert.equal(a.status, "fulfilled");
    assert.equal(a.value.rows[0].id, "fixture");
    assert.equal(a.value.cursor, "final");
    assert.equal(b.status, "rejected");
    assert.equal(b.reason.kind, kind);
    assert.equal(reads, 1);
    assert.deepEqual(previous,before);
    broken = false;
    const restored = await synchronize(api, "B", day, previous);
    assert.equal(restored.cursor, "final");
    assert.deepEqual(restored.rows, a.value.rows);
  }
});
