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
const jobs = () => db.from("notification_jobs");
async function result(job: any, response: any, receipt = false) {
  const error = response?.details?.error || "unknown";
  const status =
    response?.status === "ok"
      ? receipt
        ? "accepted"
        : "ticket"
      : error === "MessageRateExceeded" && job.attempts < 3
        ? "retry"
        : "failed";
  if (error === "DeviceNotRegistered")
    await db
      .from("notification_devices")
      .update({ active: false })
      .eq("id", job.device);
  await jobs()
    .update({
      status,
      updated: new Date().toISOString(),
      ticket: response?.id ?? job.ticket,
      result: response?.status === "ok" ? null : error,
    })
    .eq("id", job.id);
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
  // Never retry an ambiguous network outcome. A ticket only indicates queueing.
  try {
    const data = await expo("send", {
      to: token,
      title: "DAYS",
      body: "새로운 알림이 있어요.",
      data: { user_id, history, url: "days://notification?history=" + history },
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
Deno.serve(async (req) => {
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
          const due = plan(rows, p, now - 600000, now + 1);
          if (!due.length) continue;
          const { data: devices, error: bad } = await db
            .rpc("days_notice_targets")
            .eq("user_id", uid);
          if (bad) throw bad;
          for (const n of due) {
            const { error } = await db.from("notification_history").upsert(
              { ...n, user_id: uid },
              {
                onConflict: "user_id,kind,source,calendar_id,scheduled_at",
                ignoreDuplicates: true,
              },
            );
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
                  await dispatch(uid, p, n, d.id, d.token, h.id);
          }
        } catch {
          errors++;
        }
      if (users.length < 100) break;
    }
  } catch {
    errors++;
  }
  return Response.json({ errors }, { status: errors ? 500 : 200 });
});
