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
let failHistory = true;
let anniversary = false;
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
let claimed = null;
let invalid = false,
  receipt;
const now = Date.parse("2027-01-01T21:00:05Z");
Date.now = () => now;
const device = {
  user_id: "user",
  id: "device",
  token: "fixture",
  registered_at: new Date(now - 3600000).toISOString(),
};
const config = {
  FRIENDS_IMAGE_ORIGIN: "https://static.invalid",
  SUPABASE_URL: "https://mock.invalid",
  SUPABASE_ANON_KEY: "fixture",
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
  if (url.hostname === "static.invalid")
    return new Response(null, { status: 404 });
  if (url.hostname === "exp.host") {
    if (name === "getReceipts") return json({ data: { ticket: receipt } });
    assert.equal(name, "send");
    packets.push(body);
    return json({ data: { status: "ok", id: "ticket" } });
  }
  assert.equal(url.hostname, "mock.invalid");
  switch (name) {
    case "user":
      return json({ id: "user" });
    case "days_notice_friend": {
      assert.equal(body.owner_id, "user");
      if (routine) return new Response(null, { status: 403 });
      return json({
        id: "user",
        character_id: together ? "draco" : "momo",
        character_enabled: true,
      });
    }
    case "profiles":
      return json({ id: "user" });
    case "notification_preferences": {
      const prefs = {
        user_id: "user",
        starts: "22:00",
        ends: "07:00",
        task: true,
        repeating: true,
        calendar: true,
        dday: true,
        default_clock: "06:00",
        enabled: true,
        sound: false,
        badge: true,
        vibration: true,
        zone: "Asia/Seoul",
        hide_content: privacy,
        show_friend: !privacy,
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
      if (anniversary)
        return json(
          cancel && sourceReads % 2 === 0
            ? []
            : [
                {
                  kind: "dday",
                  calendar_id: "",
                  source: "shared-date",
                  offsets: [0],
                  item: {
                    title: "함께",
                    category: "연애",
                    calculation_type: "inclusive",
                    target_date: new Date(now + 9 * 3600000 - 99 * 86400000)
                      .toISOString()
                      .slice(0, 10),
                  },
                },
              ],
        );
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
      if (anniversary && request.method === "POST")
        assert.equal(body.occurrence_key, "2027-01-02");
      if (url.searchParams.has("occurrence_key")) return json([]);
      if (failHistory && request.method === "GET")
        return json({ code: "42501", message: "private" }, { status: 403 });
      return json({ id: "history", read_at: null });
    case "notification_devices":
      if (request.method === "GET")
        return json([{ id: device.id, last_test_at: claimed }]);
      if (body.last_test_at) {
        if (
          claimed ||
          !url.searchParams.get("or")?.includes("last_test_at.lt.")
        )
          return json([]);
        claimed = body.last_test_at;
        return json([{ id: device.id }]);
      }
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
async function tick(expected = 200) {
  const response = await run(
    new Request("https://mock.invalid", {
      method: "POST",
      headers: { authorization: "Bearer test" },
    }),
  );
  assert.equal(response.status, expected);
  if (expected === 500) assert.deepEqual(await response.json(), { errors: 1 });
}
await tick(500);
assert.equal(packets.length, 0);
failHistory = false;
await tick();
assert.equal(packets.length, 1);
assert.equal(packets[0].title, "📅 주간 회의");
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
assert.equal(
  packets[0].richContent.image,
  "https://static.invalid/friends-push/v1/momo.png",
);
assert.equal(packets[0].mutableContent, true);
assert.equal(packets[1].richContent, undefined);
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
assert.equal(packets[2].title, "📅 커플 일정 등록");
assert.equal(
  packets[2].richContent.image,
  "https://static.invalid/friends-push/v1/draco.png",
);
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
assert.equal(packets[3].title, "🔔 오늘의 루틴");
assert.equal(packets[3].richContent, undefined);
assert.equal(packets[3].body, "산책 · 루틴을 실천할 시간이에요.");
await tick();
assert.equal(packets.length, 4);
console.log(
  "PASS routine re-check before dispatch, Expo body and deduplication",
);

assert.equal(packets.length, 4);
for (const packet of packets) {
  assert.equal(packet.channelId, "days-011");
  assert.equal(packet.ttl, 300);
  assert.equal(
    packet.data.url,
    "days://notification?history=" + packet.data.history,
  );
  assert.equal(packet.priority, "high");
  assert.equal(packet.sound, null);
}
const digest = (await import("node:crypto"))
  .createHash("sha256")
  .update(device.token)
  .digest("hex");
async function call(action, extra = {}, sid = "fixture") {
  const payload = Buffer.from(JSON.stringify({ session_id: sid })).toString(
    "base64url",
  );
  const response = await run(
    new Request("https://mock.invalid/functions/v1/notifications/" + action, {
      method: "POST",
      headers: sid
        ? { authorization: "Bearer fixture." + payload + ".sig" }
        : {},
      body: JSON.stringify({
        owner: "user",
        digest,
        channelId: "days-011",
        ...extra,
      }),
    }),
  );
  return response.json();
}
assert.equal((await call("test", {}, null)).error, "session");
assert.equal((await call("test", { owner: "other" })).error, "session");
assert.equal((await call("test", { digest: "other" })).error, "mismatch");
assert.equal((await call("test", { channelId: "days-111" })).error, "channel");
assert.deepEqual(await call("check"), { channelId: "days-011", smart: true });
assert.equal(packets.length, 4);
routine = false;
const claim = await call("test", { to: "another-device", body: "custom" });
assert.equal(claim.queued, true, JSON.stringify(claim));
assert.equal(packets[4].to, device.token);
assert.equal(packets[4].priority, "high");
assert.equal(packets[4].body, "서버 푸시 테스트 · " + claim.id.slice(0, 8));
assert.equal(packets[4].data.probe, claim.id);
assert.equal((await call("test")).error, "limit");
for (const patch of [
  { ticket: "other" },
  { proof: "wrong" },
  { expires: 0 },
  { id: crypto.randomUUID() },
]) {
  assert.equal(
    (await call("receipt", { ...claim, ...patch })).error,
    "expired",
  );
}
assert.equal((await call("receipt", claim, "other")).error, "expired");
assert.equal((await call("receipt", claim)).receipt, "pending");
receipt = { status: "ok" };
assert.deepEqual(await call("receipt", claim), { receipt: "accepted" });
receipt = {
  status: "error",
  details: { error: "InvalidCredentials" },
  message: "never echo",
};
assert.deepEqual(await call("receipt", claim), {
  receipt: "failed",
  error: "InvalidCredentials",
});
receipt.details.error = "DeviceNotRegistered";
invalid = false;
await call("receipt", claim);
assert.equal(invalid, true);
assert.equal(packets.length, 5);
console.log(
  "PASS test device binding, channel, send limit, proof, receipt states and error filtering",
);

assert.equal((await call("test", { variant: "arbitrary" })).error, "invalid");
for (const variant of [
  "text",
  "emoji",
  "friend",
  "combined",
  "dday",
  "anniversary",
]) {
  claimed = null;
  const before = packets.length;
  const { diagnostics, queued } = await call("test", {
    variant,
    to: "outsider",
    title: "ignored",
    image: "ignored",
  });
  assert.equal(queued, true);
  assert.equal(packets.length, before + 1);
  const sent = packets.at(-1);
  assert.equal(sent.to, device.token);
  assert.equal(diagnostics.variant, variant);
  assert.equal(diagnostics.payload.to, "***");
  assert.equal(diagnostics.payload.data.user_id, "***");
  assert.equal(diagnostics.character, "draco");
  assert.equal(diagnostics.url, "응답 또는 PNG 오류");
  assert.equal(diagnostics.emoji, !["text", "friend"].includes(variant));
  assert.equal(!!sent.richContent, !["text", "emoji"].includes(variant));
  assert.equal(diagnostics.image, !!sent.richContent);
  assert.doesNotMatch(
    JSON.stringify(diagnostics),
    /fixture|outsider|ignored|proof|ticket/,
  );
}
console.log(
  "PASS six authenticated tests, image 404 fallback, masked diagnostics without a second send",
);

together = false;
receipt = job = null;
anniversary = true;
const before = packets.length;
await tick();
assert.equal(packets.length, before + 1);
assert.equal(packets.at(-1).title, "🎉 100일 기념일");
assert.equal(packets.at(-1).data.kind, "dday");
assert.match(packets.at(-1).body, /함께/);
assert.match(packets.at(-1).richContent.image, /momo.png$/);
await tick();
assert.equal(packets.length, before + 1);
job = null;
cancel = true;
await tick();
assert.equal(packets.length, before + 1);
console.log(
  "PASS automatic anniversary dispatch, recipient image, day key, duplicate Cron and delete before send",
);
