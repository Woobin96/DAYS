import {
  hasEmoji,
  message,
  packet,
  testMessage,
  variants,
  type Variant,
} from "../_shared/push.ts";
import {
  bundledOrigin,
  friendArtwork,
  type Artwork,
} from "../_shared/friends-push.ts";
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
function artwork(
  user: string,
  enabled: boolean | undefined,
  inspect?: (id: string | null, active: boolean) => void,
) {
  return friendArtwork(
    user,
    enabled,
    Deno.env.get("FRIENDS_IMAGE_ORIGIN") ?? bundledOrigin,
    async (recipient, signal) => {
      const { data, error } = await db
        .rpc("days_notice_friend", { owner_id: recipient })
        .abortSignal(signal);
      if (!error && data?.id === recipient)
        inspect?.(data.character_id, data.character_enabled);
      return error ? null : data;
    },
  );
}
async function dispatch(
  user_id: string,
  p: Preferences,
  n: Notice,
  device: string,
  token: string,
  history: string,
  image: Artwork | undefined,
  category: string,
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
  const { data: job, error: claimError } = await (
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
  if (!job) {
    if (claimError?.code !== "23505")
      diagnostic("claim", claimError?.code ?? "incomplete");
    return;
  }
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
    const data = await expo(
      "send",
      packet(
        p,
        token,
        message(n, p.hide_content, category),
        {
          user_id,
          history,
          kind: n.kind,
          source: n.source.length <= 128 ? n.source : undefined,
          day: n.day,
          url: "days://notification?history=" + history,
        },
        image,
      ),
    );
    await result(job, Array.isArray(data) ? data[0] : data);
  } catch {
    await result(job, null);
  }
}
// Sign a short-lived receipt lookup for this session, without a new table.
// An arbitrary Expo ticket must never be sufficient to query a receipt.
async function receiptProof(
  scope: string[],
  ticket: string,
  signature?: string,
) {
  const enc = new TextEncoder();
  const secret = Deno.env.get("NOTIFICATION_CRON_SECRET");
  if (!secret) throw Error("setup");
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
  const input = enc.encode(JSON.stringify(["days-test-v1", ...scope, ticket]));
  if (signature !== undefined) {
    if (!/^[A-Za-z0-9+/]{43}=$/.test(signature)) return false;
    return crypto.subtle.verify(
      "HMAC",
      key,
      Uint8Array.from(atob(signature), (c) => c.charCodeAt(0)),
      input,
    );
  }
  return btoa(
    String.fromCharCode(
      ...new Uint8Array(await crypto.subtle.sign("HMAC", key, input)),
    ),
  );
}
function providerError(response: any) {
  const code = response?.details?.error;
  return [
    "DeviceNotRegistered",
    "InvalidCredentials",
    "MismatchSenderId",
    "MessageRateExceeded",
    "HTTP401",
    "HTTP403",
  ].includes(code)
    ? code
    : "delivery";
}
const reply = (data: unknown) =>
  Response.json(data, { headers: { "Cache-Control": "no-store" } });
// Diagnostics are returned only after the session, installation digest and route match.
// Never include device tokens, history IDs, titles from real records or receipt proofs.
async function inspectPacket(
  uid: string,
  p: Preferences,
  variant: Variant,
  id: string,
  token: string,
  at: string,
) {
  let character: string | null | undefined;
  let active = false;
  const selected = await artwork(uid, true, (value, on) => {
    character = value;
    active = on;
  });
  const image =
    p.show_friend && variant !== "text" && variant !== "emoji"
      ? selected
      : undefined;
  const payload = packet(
    p,
    token,
    testMessage(variant, id),
    { user_id: uid, test: "remote", probe: id },
    image,
  );
  let url = "이미지 없음";
  if (selected) {
    try {
      const res = await fetch(selected.richContent.image, {
        redirect: "error",
        signal: AbortSignal.timeout(1500),
      });
      const png =
        res.status === 200 &&
        res.headers.get("content-type")?.split(";")[0] === "image/png";
      const bytes = png ? new Uint8Array(await res.arrayBuffer()) : undefined;
      url =
        bytes &&
        [137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => bytes[i] === n)
          ? "HTTPS · 200 · PNG"
          : "응답 또는 PNG 오류";
      if (!png) await res.body?.cancel();
    } catch {
      url = "다운로드 확인 실패";
    }
  }
  const diagnostics = {
    variant,
    at,
    zone: p.zone,
    url,
    character: character === undefined ? "조회 실패" : (character ?? "미선택"),
    active,
    display: p.show_friend === true,
    image: !!image,
    emoji: hasEmoji(payload.title),
    payload: {
      ...payload,
      to: "***",
      data: { user_id: "***", test: "remote", probe: "***" },
    },
  };
  return { payload, diagnostics };
}

async function upcoming(uid: string, p: Preferences) {
  const now = Date.now();
  const [{ data, error }, together, routine] = await Promise.all([
    db.rpc("days_notice_sources", { owner_id: uid }),
    sharedSources(uid),
    sharedSources(uid, true),
  ]);
  if (error) return null;
  const rows = [...data, ...together, ...routine];
  const next = plan(rows, p, now, now + 7 * 86400000)[0];
  if (!next) return null;
  const kind = isRoutine(next)
    ? "ROUTINE"
    : next.kind === "dday" && !p.hide_content
      ? next.detail
      : next.kind;
  return {
    kind: next.calendar_id.startsWith("our:") ? "TOGETHER · " + kind : kind,
    at: next.scheduled_at,
    zone: p.zone,
  };
}

async function testPush(req: Request, action: string) {
  let owner;
  try {
    owner = await identity(req);
  } catch {
    return reply({ error: "session" });
  }
  const { uid, sid } = owner;
  const body = await req.json().catch(() => null);
  if (body?.owner !== uid || typeof body?.digest !== "string")
    return reply({ error: "session" });
  const { data: p, error } = await db
    .from("notification_preferences")
    .select("*")
    .eq("user_id", uid)
    .maybeSingle();
  if (error) return reply({ error: "setup" });
  if (!p?.enabled) return reply({ error: "disabled" });
  const { data: device, error: lookup } = await db
    .from("notification_devices")
    .select("id,last_test_at")
    .match({ user_id: uid, session_id: sid, active: true })
    .maybeSingle();
  if (lookup) return reply({ error: "setup" });
  if (!device) return reply({ error: "device" });
  const { data: target, error: route } = await db
    .rpc("days_notice_targets")
    .eq("user_id", uid)
    .eq("id", device.id)
    .maybeSingle<{ id: string; token: string; registered_at: string }>();
  if (route) return reply({ error: "setup" });
  if (!target) return reply({ error: "device" });
  const digest = Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(target.token),
      ),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  if (digest !== body.digest) return reply({ error: "mismatch" });
  const channelId = channel(p);
  if (action === "check") {
    if (body.inspect === true)
      return reply({
        channelId,
        upcoming: await upcoming(uid, p),
        smart: true,
      });
    return reply({ channelId, smart: true });
  }
  const id = action === "test" ? crypto.randomUUID() : body.id;
  if (typeof id !== "string" || !/^[a-f0-9-]{36}$/i.test(id))
    return reply({ error: "invalid" });
  const scope = [uid, sid, device.id, target.registered_at, digest, id];
  if (action === "receipt") {
    const { ticket, proof, expires } = body;
    if (
      typeof ticket !== "string" ||
      ticket.length > 128 ||
      typeof proof !== "string" ||
      !Number.isSafeInteger(expires) ||
      expires <= Date.now() ||
      !(await receiptProof([...scope, String(expires)], ticket, proof))
    )
      return reply({ error: "expired" });
    const table = await expo("getReceipts", { ids: [ticket] });
    if (!table || table.status === "error") return reply({ error: "lookup" });
    const item = table[ticket];
    if (!item) return reply({ receipt: "pending" });
    if (item.status === "ok") return reply({ receipt: "accepted" });
    if (
      item.details?.error === "DeviceNotRegistered" &&
      Date.parse(device.last_test_at) === expires - 86400000
    )
      await db
        .from("notification_devices")
        .update({ active: false })
        .match({
          id: device.id,
          user_id: uid,
          session_id: sid,
          active: true,
          last_test_at: device.last_test_at,
        })
        .lte("registered_at", device.last_test_at);
    return reply({ receipt: "failed", error: providerError(item) });
  }
  if (body.channelId !== channelId) return reply({ error: "channel" });
  if (!Deno.env.get("NOTIFICATION_CRON_SECRET"))
    return reply({ error: "setup" });
  const variant: Variant = body.variant ?? "friend";
  if (!variants.includes(variant)) return reply({ error: "invalid" });
  const claimedAt = new Date().toISOString();
  const cutoff = new Date(Date.now() - 60000).toISOString();
  const claim = await db
    .from("notification_devices")
    .update({ last_test_at: claimedAt })
    .match({ id: device.id, active: true, user_id: uid, session_id: sid })
    .eq("registered_at", target.registered_at)
    .or("last_test_at.is.null,last_test_at.lt." + cutoff)
    .select("id")
    .maybeSingle();
  if (claim.error) return reply({ error: "setup" });
  if (!claim.data) return reply({ error: "limit" });
  const { payload, diagnostics } = await inspectPacket(
    uid,
    p,
    variant,
    id,
    target.token,
    claimedAt,
  );
  const { data: current, error: changed } = await db
    .rpc("days_notice_targets")
    .eq("user_id", uid)
    .eq("id", device.id)
    .eq("registered_at", target.registered_at)
    .maybeSingle<{ token: string }>();
  if (changed || current?.token !== target.token)
    return reply({ error: "device" });
  const data = await expo("send", payload);
  const result = Array.isArray(data) ? data[0] : data;
  if (result?.status !== "ok" || typeof result.id !== "string") {
    if (result?.details?.error === "DeviceNotRegistered")
      await db
        .from("notification_devices")
        .update({ active: false })
        .match({ id: device.id, user_id: uid, session_id: sid, active: true })
        .eq("last_test_at", claimedAt)
        .lte("registered_at", claimedAt);
    return reply({ error: providerError(result), diagnostics });
  }
  const expires = Date.parse(claimedAt) + 86400000;
  const proof = await receiptProof([...scope, String(expires)], result.id);
  return reply({
    queued: true,
    id,
    ticket: result.id,
    proof,
    expires,
    diagnostics,
  });
}
Deno.serve(async (req) => {
  const action = new URL(req.url).pathname.match(
    /\/notifications\/(test|receipt|check)$/,
  )?.[1];
  if (req.method === "POST" && action) {
    try {
      return await testPush(req, action);
    } catch {
      return reply({ error: action === "test" ? "uncertain" : "network" });
    }
  }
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
          // One optional lookup per due recipient, concurrent with source revalidation.
          // No cache across users or Cron invocations. Recheck the latest opt-out below.
          const image = devices.length
            ? artwork(uid, p.show_friend)
            : undefined;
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
            const occurrence =
              n.kind === "dday" || isRoutine(n)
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
            const { data: h, error: historyError } = await db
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
            if (historyError) {
              diagnostic("history", historyError.code);
              errors++;
              continue;
            }
            if (h && !h.read_at)
              for (const d of devices)
                if (Date.parse(d.registered_at) <= Date.parse(n.scheduled_at))
                  await dispatch(
                    uid,
                    latest,
                    n,
                    d.id,
                    d.token,
                    h.id,
                    latest.show_friend === true ? await image : undefined,
                    row.item.category_name || row.item.category_id || "",
                  );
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
