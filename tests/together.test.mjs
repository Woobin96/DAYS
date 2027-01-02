import test from "node:test";
import assert from "node:assert/strict";
import { draft, makeEvent } from "../src/services/calendar/form.ts";
import { adjust } from "../src/services/calendar/adjust.ts";
import { expand } from "../src/services/calendar/expand.ts";
import { daysTogether, milestones } from "../src/services/together/dates.ts";
import { defaults, plan } from "../supabase/functions/_shared/plan.ts";
const zone = "Asia/Seoul";
const f = { ...draft("2028-02-29", zone, 23), title: "일정" };
test("Picker · leap day, midnight, manual end and duration", () => {
  assert.equal(f.end, "2028-03-01");
  const next = adjust(f, { start: "2028-12-31" }, false);
  assert.equal(next.end, "2029-01-01");
  assert.equal(adjust(f, { start: "2028-12-31" }, true).end, f.end);
  assert.throws(() =>
    makeEvent({ ...f, end: f.start, to: f.from }, "id", "me"),
  );
  assert.equal(
    makeEvent({ ...f, allDay: true }, "id", "me").endsAt,
    "2028-03-02",
  );
  const dst = { ...draft("2027-03-14", "America/New_York", 0), title: "DST" };
  assert.equal(adjust(dst, { from: "01:30" }, false).to, "03:30");
  assert.throws(() =>
    makeEvent({ ...dst, from: "02:30", to: "04:00" }, "id", "me"),
  );
});
test("Calendar · recurring spans, cancelled occurrence and cutoff", () => {
  const event = makeEvent({ ...f, freq: "DAILY" }, "id", "me");
  const items = expand(
    [
      {
        ...event,
        exceptions: [{ day: "2028-03-01", value: null }],
        cutoff: "2028-03-03",
      },
    ],
    [],
    "2028-02-29",
    "2028-03-10",
    zone,
  );
  assert.deepEqual(
    items.map((i) => i.originalDay),
    ["2028-02-29", "2028-03-02"],
  );
  assert.equal(items[1].ordinal, 3);
});
test("OUR DAYS · D+1, 100-day milestone and leap anniversary", () => {
  const since = "2024-02-29";
  assert.equal(daysTogether(since, since), 1);
  const list = milestones(since, since, "2026-02-28");
  assert.ok(list.some((i) => i.id === "d400"));
  assert.equal(daysTogether(since, list.find((i) => i.id === "d100").day), 100);
  assert.deepEqual(
    list.filter((i) => i.id.startsWith("y")).map((i) => i.day),
    ["2025-02-28"],
  );
});
test("OUR DAYS · activity obeys user settings and deduplicates by relationship", () => {
  const instant = "2027-03-01T03:15:00Z";
  const ms = Date.parse(instant);
  const n = {
    kind: "task",
    calendar_id: "our:pair",
    source: "completion",
    changed: instant,
    item: { title: "공유 할 일 완료", instant, together: "OUR DAYS" },
  };
  const send = (p) => plan([n, n], { ...defaults, ...p }, ms, ms + 1);
  assert.equal(send({}).length, 1);
  assert.equal(send({})[0].detail, "OUR DAYS");
  assert.equal(send({ hide_content: true })[0].title, "DAYS");
  assert.equal(send({ hide_content: true })[0].detail, "알림이 있습니다.");
  assert.equal(send({ quiet: true, starts: "12:00", ends: "13:00" }).length, 0);
  assert.equal(send({ task: false }).length, 0);
  assert.equal(plan([n], defaults, ms + 1, ms + 2).length, 0);
});
