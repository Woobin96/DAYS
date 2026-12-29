// Node 24+. No network, credentials, devices or project required.
import assert from "node:assert/strict";
import { registerHooks, createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const require = createRequire(import.meta.url);
registerHooks({
  resolve(name, ctx, next) {
    if (name.startsWith("npm:@supabase/"))
      return {
        shortCircuit: true,
        url: pathToFileURL(require.resolve("@supabase/supabase-js")).href,
      };
    return next(name, ctx);
  },
});
let routine = false,
  routineReads = 0;
let together = false,
  unlinked = false,
  pairReads = 0;
let run,
  sourceReads = 0,
  job,
  privacy = false,
  cancel = false;
const packets = [];
let invalid = false,
  receipt;
const now = Date.now();
const device = {
  user_id: "user",
  id: "device",
  token: "fixture",
  registered_at: new Date(now - 3600000).toISOString(),
};
const config = {
  SUPABASE_URL: "https://mock.invalid",
  SUPABASE_SERVICE_ROLE_KEY: "fixture",
  NOTIFICATION_CRON_SECRET: "test",
};
globalThis.Deno = {
  env: { get: (key) => config[key] },
  serve: (fn) => (run = fn),
};
globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  const name = url.pathname.split("/").pop();
  const json = Response.json.bind(Response);
  const body = request.body ? await request.json() : null;
  const single = request.headers.get("accept")?.includes("object");
  if (url.hostname === "exp.host") {
    if (name === "getReceipts") return json({ data: { ticket: receipt } });
    assert.equal(name, "send");
    packets.push(body);
    return json({ data: { status: "ok", id: "ticket" } });
  }
  assert.equal(url.hostname, "mock.invalid");
  switch (name) {
    case "notification_preferences": {
      const prefs = {
        user_id: "user",
        starts: "22:00",
        ends: "07:00",
        task: true,
        repeating: true,
        calendar: true,
        enabled: true,
        zone: "Asia/Seoul",
        hide_content: privacy,
      };
      return json(single ? prefs : [prefs]);
    }
    case "days_notice_targets":
      return json(single ? device : [device]);
    case "days_routine_sources": {
      if (!routine || (++routineReads === 3 && cancel)) return json([]);
      const local = new Date(now + 9 * 3600000).toISOString();
      return json([
        {
          kind: "task",
          source: "routine:fixture:" + local.slice(0, 10),
          calendar_id: "routine",
          offsets: [0],
          item: {
            title: "산책",
            due_date: local.slice(0, 10),
            due_time: local.slice(11, 16),
            timezone: "Asia/Seoul",
            together: "루틴을 실천할 시간이에요.",
          },
        },
      ]);
    }
    case "days_together_sources":
      if (routine || !together || (++pairReads === 3 && unlinked))
        return json([]);
      return json([
        {
          kind: "calendar",
          source: "activity",
          calendar_id: "our:fixture",
          offsets: [0],
          item: {
            title: "커플 일정 등록",
            together: "OUR DAYS",
            instant: new Date(now - 5000).toISOString(),
          },
        },
      ]);
    case "days_notice_sources":
      if (together) return json([]);
      sourceReads++;
      return json([
        {
          kind: "calendar",
          source: "event",
          calendar_id: "",
          clock: "09:00",
          offsets: [10],
          item: {
            start_at: new Date(now + 590000).toISOString(),
            title: sourceReads % 2 ? "old" : "주간 회의",
            cancelled: cancel && sourceReads % 2 === 0,
          },
        },
      ]);
    case "notification_history":
      if (url.searchParams.has("occurrence_key")) return json([]);
      return json({ id: "history", read_at: null });
    case "notification_devices":
      invalid = body.active === false;
      return json([]);
    case "notification_jobs":
      if (receipt && url.searchParams.get("status") === "eq.ticket")
        return json([job]);
      if (request.method === "POST") {
        job = { ...body, id: "job", attempts: 1, status: "sending" };
        return json(job);
      }
      if (request.method === "PATCH") {
        if (url.searchParams.has("id")) Object.assign(job, body);
        return json([]);
      }
      if (url.searchParams.has("history") && job) return json([job]);
      return json([]);
  }
  throw Error("unexpected request");
};
await import("../../supabase/functions/notifications/index.ts");
async function tick() {
  const response = await run(
    new Request("https://mock.invalid", {
      method: "POST",
      headers: { authorization: "Bearer test" },
    }),
  );
  assert.equal(response.status, 200);
}
await tick();
assert.equal(packets.length, 1);
assert.equal(packets[0].title, "주간 회의");
assert.match(packets[0].body, /10분 후 시작/);
assert.equal(packets[0].data.history, "history");
assert.equal(job.status, "ticket");
await tick();
assert.equal(packets.length, 1);
job = null;
cancel = true;
await tick();
assert.equal(packets.length, 1);
cancel = false;
privacy = true;
await tick();
assert.equal(packets[1].title, "DAYS");
console.log(
  "PASS mock Expo payload, fresh title, ticket, duplicate, cancellation and privacy",
);
receipt = { status: "ok" };
await tick();
assert.equal(job.status, "accepted");
job.status = "ticket";
receipt = { status: "error", details: { error: "DeviceNotRegistered" } };
await tick();
assert.equal(job.status, "failed");
assert.equal(invalid, true);
console.log("PASS mock receipt accepted and invalid route deactivated");

job = receipt = null;
together = unlinked = true;
privacy = false;
await tick();
assert.equal(job.result, "pair_changed");
assert.equal(packets.length, 2);
job = null;
unlinked = false;
await tick();
assert.equal(packets[2].title, "커플 일정 등록");
assert.equal(packets[2].body, "OUR DAYS");
await tick();
assert.equal(packets.length, 3);
console.log(
  "PASS mock shared notification, disconnect before send and duplicate",
);

job = null;
routine = cancel = true;
await tick();
assert.equal(job.result, "routine_changed");
assert.equal(packets.length, 3);
job = null;
cancel = false;
await tick();
assert.equal(packets[3].title, "산책");
assert.equal(packets[3].body, "루틴을 실천할 시간이에요.");
await tick();
assert.equal(packets.length, 4);
console.log(
  "PASS routine re-check before dispatch, Expo body and deduplication",
);
