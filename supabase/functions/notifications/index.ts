import { identity } from "../_shared/gc-security.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import {
  channel,
  plan,
  type Preferences,
  type Notice,
} from "../_shared/plan.ts";
const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
async function expo(path: string, body: unknown) {
  const key = Deno.env.get("EXPO_ACCESS_TOKEN");
  const r = await fetch("https://exp.host/--/api/v2/push/" + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(key ? { Authorization: "Bearer " + key } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok)
    return {
      status: "error",
      details: {
        error: r.status === 429 ? "MessageRateExceeded" : "HTTP" + r.status,
      },
    };
  return (await r.json()).data;
}
// Emit only normalized categories. Provider messages and recipients can contain tokens.
function diagnostic(stage: string, code: unknown) {
  const value =
    typeof code === "string" &&
    /^(DeviceNotRegistered|MessageRateExceeded|InvalidCredentials|MismatchSenderId|MessageTooBig|HTTP[0-9]{3}|[0-9A-Z]{5}|network|incomplete)$/.test(
      code,
    )
      ? code
      : "unknown";
  console.warn(
    JSON.stringify({ component: "notifications", stage, code: value }),
  );
}
const jobs = () => db.from("notification_jobs");
async function result(job: any, response: any, receipt = false) {
  const error = response?.details?.error || "unknown";
  const status =
    response?.status === "ok" && (receipt || typeof response.id === "string")
      ? receipt
        ? "accepted"
        : "ticket"
      : error === "MessageRateExceeded" && job.attempts < 3
        ? "retry"
        : "failed";
  if (status === "failed" || status === "retry")
    diagnostic(receipt ? "receipt" : "ticket", error);
  if (error === "DeviceNotRegistered")
    await db
      .from("notification_devices")
      .update({ active: false })
      .eq("id", job.device)
      .lte("registered_at", job.updated);
  await jobs()
    .update({
      status,
      updated: new Date().toISOString(),
      ticket: response?.id ?? job.ticket,
      result: response?.status === "ok" ? null : error,
    })
    .eq("id", job.id);
}
function isRoutine(n: Pick<Notice, "kind" | "source">) {
  return n.kind === "task" && n.source.startsWith("routine:");
}
async function sharedSources(uid: string, routine = false) {
  try {
    const { data, error } = await db.rpc(
      routine ? "days_routine_sources" : "days_together_sources",
      {
        owner_id: uid,
      },
    );
    if (error) {
      diagnostic(routine ? "routine" : "together", error.code);
      return [];
    }
    return Array.isArray(data) ? data : [];
  } catch {
    diagnostic(routine ? "routine" : "together", "unavailable");
    return [];
  }
}
async function dispatch(
  user_id: string,
  p: Preferences,
  n: Notice,
  device: string,
  token: string,
  history: string,
) {
  const { data: prior } = await jobs()
    .select("*")
    .eq("history", history)
    .eq("device", device)
    .maybeSingle();
  if (
    prior &&
    (prior.status !== "retry" ||
      Date.now() - Date.parse(prior.updated) <
        30000 * 2 ** (prior.attempts - 1))
  )
    return;
  const { data: job } = await (
    prior
      ? jobs()
          .update({
            status: "sending",
            updated: new Date().toISOString(),
            attempts: prior.attempts + 1,
          })
          .eq("id", prior.id)
          .eq("status", "retry")
      : jobs().insert({
          user_id,
          device,
          history,
          scheduled_at: n.scheduled_at,
        })
  )
    .select()
    .single();
  if (!job) return;
  const { data: current, error: routeError } = await db
    .rpc("days_notice_targets")
    .eq("user_id", user_id)
    .eq("id", device)
    .maybeSingle();
  if (
    routeError ||
    !current ||
    typeof current !== "object" ||
    !("token" in current) ||
    current.token !== token
  ) {
    await jobs()
      .update({
        status: "retry",
        result: "route_changed",
        updated: new Date().toISOString(),
      })
      .eq("id", job.id);
    return;
  }
  if (isRoutine(n) || n.calendar_id.startsWith("our:")) {
    const currentRows = await sharedSources(user_id, isRoutine(n));
    const at = Date.parse(n.scheduled_at);
    if (
      !plan(currentRows, p, at, at + 1).some(
        (v) =>
          v.calendar_id === n.calendar_id &&
          v.source === n.source &&
          v.kind === n.kind &&
          v.title === n.title,
      )
    ) {
      await jobs()
        .update({
          status: "failed",
          result: isRoutine(n) ? "routine_changed" : "pair_changed",
        })
        .eq("id", job.id);
      return;
    }
  }
  // Never retry an ambiguous network outcome. A ticket only indicates queueing.
  try {
    const data = await expo("send", {
      to: token,
      title: n.title,
      body: n.detail,
      data: {
        user_id,
        history,
        kind: n.kind,
        source: n.source.length <= 128 ? n.source : undefined,
        day: n.day,
        url: "days://notification?history=" + history,
      },
      channelId: channel(p),
      sound: p.sound ? "default" : null,
      ...(p.badge ? { badge: 1 } : {}),
      ttl: 300,
    });
    await result(job, Array.isArray(data) ? data[0] : data);
  } catch {
    await result(job, null);
  }
}
// A test can only address the active device of the verified caller.
// Neither the payload nor the destination is supplied by the app.
async function testPush(req: Request) {
  let owner;
  try {
    owner = await identity(req);
  } catch {
    return Response.json({ error: "session" }, { status: 401 });
  }
  const { uid, sid } = owner;
  const { data: p, error } = await db
    .from("notification_preferences")
    .select("*")
    .eq("user_id", uid)
    .maybeSingle();
  if (error || !p?.enabled)
    return Response.json({ error: "disabled" }, { status: 403 });
  const { data: device } = await db
    .from("notification_devices")
    .select("id")
    .match({ user_id: uid, session_id: sid, active: true })
    .maybeSingle();
  if (!device) return Response.json({ error: "device" }, { status: 403 });
  const { data: target } = await db
    .rpc("days_notice_targets")
    .eq("user_id", uid)
    .eq("id", device.id)
    .maybeSingle<{ id: string; token: string }>();
  if (!target) return Response.json({ error: "device" }, { status: 403 });
  const cutoff = new Date(Date.now() - 60000).toISOString();
  const claim = await db
    .from("notification_devices")
    .update({ last_test_at: new Date().toISOString() })
    .match({ id: device.id, active: true, user_id: uid, session_id: sid })
    .or("last_test_at.is.null,last_test_at.lt." + cutoff)
    .select("id")
    .maybeSingle();
  if (claim.error) return Response.json({ error: "setup" }, { status: 503 });
  if (!claim.data) return Response.json({ error: "limit" }, { status: 429 });
  try {
    const data = await expo("send", {
      to: target.token,
      title: "DAYS",
      body: "서버 푸시 테스트 알림입니다.",
      data: { user_id: uid, test: "remote" },
      channelId: channel(p),
      sound: p.sound ? "default" : null,
      ttl: 60,
    });
    const ticket = Array.isArray(data) ? data[0] : data;
    if (ticket?.status === "ok" && ticket.id)
      return Response.json({ queued: true });
    diagnostic("test-ticket", ticket?.details?.error);
    if (ticket?.details?.error === "DeviceNotRegistered")
      await db
        .from("notification_devices")
        .update({ active: false })
        .eq("id", target.id);
  } catch {
    diagnostic("test-send", "network");
    /* Unknown outcome. Never submit the same test twice. */
  }
  return Response.json({ error: "delivery" }, { status: 502 });
}
Deno.serve(async (req) => {
  if (
    req.method === "POST" &&
    new URL(req.url).pathname.endsWith("/notifications/test")
  )
    return testPush(req);
  const key = Deno.env.get("NOTIFICATION_CRON_SECRET");
  if (
    req.method !== "POST" ||
    !key ||
    req.headers.get("authorization") !== "Bearer " + key
  )
    return new Response(null, { status: 403 });
  let errors = 0;
  try {
    const now = Date.now();
    const { data: pending, error } = await jobs()
      .select("*")
      .eq("status", "ticket")
      .lt("updated", new Date(now - 900000).toISOString())
      .limit(100);
    if (error) throw error;
    if (pending.length)
      try {
        const receipts = await expo("getReceipts", {
          ids: pending.map((j) => j.ticket),
        });
        for (const j of pending)
          if (receipts[j.ticket] || now - Date.parse(j.updated) > 86400000)
            await result(j, receipts[j.ticket], true);
      } catch {
        diagnostic("receipt-query", "network");
        errors++;
      }
    await jobs()
      .update({ status: "expired" })
      .in("status", ["sending", "retry"])
      .lt("scheduled_at", new Date(now - 600000).toISOString());
    for (let offset = 0; ; offset += 100) {
      const { data: users, error } = await db
        .from("notification_preferences")
        .select()
        .eq("enabled", true)
        .order("user_id")
        .range(offset, offset + 99);
      if (error) throw error;
      for (const p of users)
        try {
          const uid = p.user_id;
          const { data: rows, error } = await db.rpc("days_notice_sources", {
            owner_id: uid,
          });
          if (error) throw error;
          const due = plan(
            [
              ...rows,
              ...(await sharedSources(uid)),
              ...(await sharedSources(uid, true)),
            ],
            p,
            now - 600000,
            now + 1,
            now,
          );
          if (!due.length) continue;
          const { data: devices, error: bad } = await db
            .rpc("days_notice_targets")
            .eq("user_id", uid);
          if (bad) throw bad;
          for (const candidate of due) {
            // Re-read only due accounts before claiming a delivery. Never send a stale edit or cancelled occurrence.
            const [
              { data: latest, error: prefError },
              { data: snapshot, error: sourceError },
            ] = await Promise.all([
              db
                .from("notification_preferences")
                .select()
                .eq("user_id", uid)
                .single(),
              isRoutine(candidate) || candidate.calendar_id.startsWith("our:")
                ? sharedSources(uid, isRoutine(candidate)).then((data) => ({
                    data,
                    error: null,
                  }))
                : db.rpc("days_notice_sources", { owner_id: uid }),
            ]);
            if (prefError || sourceError) throw prefError || sourceError;
            const row = snapshot.find(
              (r: Notice) =>
                r.source === candidate.source &&
                r.kind === candidate.kind &&
                r.calendar_id === candidate.calendar_id,
            );
            if (!row || !latest.enabled) continue;
            const at = Date.parse(candidate.scheduled_at);
            const sentAt = Date.now();
            if (sentAt - at > 600000) continue;
            const n = plan([row], latest, at, at + 1, sentAt).find(
              (v) => v.day === candidate.day,
            );
            if (!n) continue;
            const single =
              (n.kind === "calendar" || n.kind === "google") &&
              row.offsets.length === 1 &&
              !row.custom_day;
            const occurrence = isRoutine(n)
              ? n.day
              : single
                ? n.kind === "google" || !row.item.recurrence_rule
                  ? "single"
                  : n.day
                : null;
            if (occurrence) {
              const { data: old, error: lookup } = await db
                .from("notification_history")
                .select("scheduled_at")
                .match({
                  user_id: uid,
                  kind: n.kind,
                  source: n.source,
                  calendar_id: n.calendar_id,
                  day: n.day,
                })
                .is("occurrence_key", null)
                .limit(1);
              if (lookup) throw lookup;
              if (old.length && Date.parse(old[0].scheduled_at) !== at)
                continue;
            }
            const { error } = await db.from("notification_history").upsert(
              { ...n, user_id: uid, occurrence_key: occurrence },
              {
                onConflict: "user_id,kind,source,calendar_id,scheduled_at",
                ignoreDuplicates: true,
              },
            );
            if (error?.code === "23505" && occurrence) continue;
            if (error) throw error;
            if (!devices.length) continue;
            const { data: h } = await db
              .from("notification_history")
              .select("id,read_at")
              .match({
                user_id: uid,
                kind: n.kind,
                source: n.source,
                calendar_id: n.calendar_id,
                scheduled_at: n.scheduled_at,
              })
              .single();
            if (h && !h.read_at)
              for (const d of devices)
                if (Date.parse(d.registered_at) <= Date.parse(n.scheduled_at))
                  await dispatch(uid, latest, n, d.id, d.token, h.id);
          }
        } catch (e) {
          diagnostic("schedule", (e as { code?: string })?.code);
          errors++;
        }
      if (users.length < 100) break;
    }
  } catch (e) {
    diagnostic("cron", (e as { code?: string })?.code);
    errors++;
  }
  return Response.json({ errors }, { status: errors ? 500 : 200 });
});
