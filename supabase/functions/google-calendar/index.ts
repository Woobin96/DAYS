import { assertDayRemoved, syncDay } from "../_shared/dday-google.ts";
import {
  adminClient,
  checked,
  env,
  identity,
  grant,
  googleCall,
  hash,
  random,
  redirect,
  scopes,
  seal,
  unseal,
  leased,
  revoke,
  eventId,
  type Token,
} from "../_shared/gc-security.ts";
import {
  GoogleError,
  calendars,
  eventPath,
  eventFields,
  writable,
  project,
  eventBody,
  instances,
  synchronize,
  type GoogleEvent,
} from "../_shared/google.ts";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const answer = (body: unknown) => Response.json(body, { headers });
const problem = (e: unknown) => (e instanceof GoogleError ? e.kind : "network");
function expect(condition: unknown, kind = "invalid"): asserts condition {
  if (!condition) throw new GoogleError(kind);
}
function target(v: string) {
  if (v === "days://my") return v;
  const url = new URL(v);
  expect(
    url.pathname === "/my" &&
      !url.search &&
      !url.hash &&
      !url.username &&
      !url.password &&
      (url.protocol === "https:" ||
        (url.hostname === "localhost" && url.protocol === "http:")) &&
      env("GC_WEB_ORIGINS")
        .split(",")
        .some((origin) => origin.trim() === url.origin),
  );
  return url.href;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  try {
    expect(req.method === "POST");
    const { uid, sid } = await identity(req),
      db = adminClient();
    const b = await req.json();
    const { action, calendar: cal } = b;
    return await leased(db, uid, async (commit) => {
      const own = (table: string) =>
        db.from(table).select("*").eq("user_id", uid);
      const conn = checked(
        await own("google_calendar_connections").maybeSingle(),
      );
      const context = uid + ":tokens";
      if (action === "start") {
        expect(typeof b.proof === "string" && b.proof.length >= 32);
        const verifier = random(),
          state = random();
        const qs = new URLSearchParams({
          client_id: env("GC_CLIENT_ID"),
          redirect_uri: redirect(),
          response_type: "code",
          scope: scopes.join(" "),
          access_type: "offline",
          prompt: "select_account consent",
          state,
          code_challenge: await hash(verifier),
          code_challenge_method: "S256",
        });
        checked(
          await db
            .from("google_calendar_oauth")
            .delete()
            .lt("expires", new Date().toISOString()),
        );
        checked(
          await db.from("google_calendar_oauth").upsert({
            user_id: uid,
            proof: await hash(b.proof),
            digest: await hash(state),
            session_id: sid,
            stage: "start",
            target: target(b.target),
            cipher: await seal(uid + ":oauth", verifier),
            expires: new Date(Date.now() + 600000).toISOString(),
          }),
        );
        return answer({
          url: "https://accounts.google.com/o/oauth2/v2/auth?" + qs,
        });
      }
      if (action === "disconnect") {
        expect(conn && conn.id === b.connection, "expired");
        await revoke(db, uid, commit);
        return answer({ ok: true });
      }
      if (action === "finish") {
        expect(typeof b.proof === "string" && typeof b.ticket === "string");
        const { data: r, error } = await db
          .from("google_calendar_oauth")
          .delete()
          .eq("user_id", uid)
          .eq("session_id", sid)
          .eq("proof", await hash(b.proof))
          .eq("digest", await hash(b.ticket))
          .eq("stage", "finish")
          .gt("expires", new Date().toISOString())
          .select()
          .single();
        expect(!error && r, "expired");
        const { code, verifier } = await unseal(uid + ":oauth", r.cipher);
        const tokens = await grant({
          grant_type: "authorization_code",
          code,
          redirect_uri: redirect(),
          code_verifier: verifier,
        });
        const items = await calendars(googleCall(async () => tokens.access));
        const account = items.find((item) => item.primary)?.id;
        expect(account, "permission");
        expect(!conn || conn.account === account, "different");
        const current = checked(
          await own("google_calendar_vault").maybeSingle(),
        );
        if (!tokens.refresh && current && conn?.account === account)
          tokens.refresh = (await unseal(context, current.cipher)).refresh;
        expect(tokens.refresh, "reauth");
        const owner = checked(
          await db
            .from("google_calendar_connections")
            .select("user_id")
            .eq("account", account)
            .maybeSingle(),
        );
        expect(!owner || owner.user_id === uid, "different");
        await commit("connect", {
          account,
          cipher: await seal(context, tokens),
          items,
        });
        return answer({ ok: true });
      }
      expect(conn && conn.id === b.connection, "expired");
      const connection = conn.id;
      if (action === "settings") {
        expect(
          typeof b.auto === "boolean" ||
            typeof b.selected === "boolean" ||
            b.target === null ||
            typeof b.target === "string",
        );
        await commit("settings", {
          connection,
          calendar: cal,
          selected: b.selected,
          auto: b.auto,
          target: b.target,
        });
        return answer({ ok: true });
      }
      const vault = checked(await own("google_calendar_vault").single());
      expect(vault, "reauth");
      let tokens: Token = await unseal(context, vault.cipher);
      const api = googleCall(async (force) => {
        if (force || tokens.expires < Date.now() + 90000) {
          tokens = await grant(
            { grant_type: "refresh_token", refresh_token: tokens.refresh },
            tokens,
          );
          checked(
            await db
              .from("google_calendar_vault")
              .update({ cipher: await seal(context, tokens) })
              .eq("user_id", uid)
              .eq("connection_id", connection)
              .select("user_id")
              .single(),
          );
        }
        return tokens.access;
      });
      try {
        if (action === "list") {
          const items = await calendars(api);
          expect(
            items.some((item) => item.primary),
            "permission",
          );
          await commit("list", { connection, items });
          return answer({ ok: true });
        }
        expect(typeof cal === "string" && cal.length > 0);
        const selected = checked(
          await own("google_calendars").eq("calendar_id", cal).maybeSingle(),
        );
        expect(selected?.selected, "permission");
        const cursorContext = JSON.stringify([uid, connection, cal]);
        async function sync(force = false, removedDayId?: string) {
          const state = checked(
            await own("google_calendar_sync_state")
              .eq("calendar_id", cal)
              .maybeSingle(),
          );
          const previous =
            state && selected.window_start
              ? {
                  start: selected.window_start,
                  end: selected.window_end,
                  cursor: await unseal(cursorContext, state.cursor_cipher),
                }
              : undefined;
          const snapshot = await synchronize(
            api,
            cal,
            new Date().toISOString().slice(0, 10),
            previous,
            force,
          );
          if (removedDayId) assertDayRemoved(snapshot.rows, removedDayId);
          await commit("snapshot", {
            connection,
            calendar: cal,
            ...snapshot,
            cursor: await seal(cursorContext, snapshot.cursor),
          });
        }
        if (action === "sync") {
          if (
            b.automatic &&
            (!conn.auto_sync ||
              Date.now() - Date.parse(selected.last_success) < 30000)
          )
            return answer({ ok: true });
          await sync();
          return answer({ ok: true });
        }
        if (action === "range") {
          expect(Date.parse(b.end) - Date.parse(b.start) <= 93 * 86400000);
          return answer({
            rows: await instances(api, cal, { start: b.start, end: b.end }),
          });
        }
        const fetchEvent = async (id: string): Promise<GoogleEvent> => {
          expect(typeof id === "string" && /^[a-zA-Z0-9_-]{1,1024}$/.test(id));
          const data = await api(eventPath(cal, id), { fields: eventFields });
          expect(data.status !== "cancelled", "missing");
          return data;
        };
        if (action === "detail")
          return answer({ event: project(await fetchEvent(b.id)) });
        expect(
          ["insert", "patch", "delete", "export", "dday"].includes(action),
        );
        const live = await api(
          "/users/me/calendarList/" + encodeURIComponent(cal),
          { fields: "accessRole" },
        );
        if (!writable(live.accessRole)) {
          checked(
            await db
              .from("google_calendars")
              .update({ role: live.accessRole ?? "none" })
              .eq("user_id", uid)
              .eq("calendar_id", cal),
          );
          throw new GoogleError("permission");
        }
        expect(writable(selected.role), "permission");
        if (action === "dday") {
          expect(
            typeof b.requestId === "string" &&
              /^[a-f0-9-]{36}$/.test(b.requestId),
          );
          const key = {
            user_id: uid,
            connection_id: connection,
            dday_id: b.requestId,
          };
          const table = () => db.from("google_dday_links");
          const job = checked(
            await table().select("*").match(key).maybeSingle(),
          );
          expect(job?.pending && job.generation === b.generation, "conflict");
          expect(
            job.calendar_id
              ? job.calendar_id === cal
              : conn.default_calendar
                ? conn.default_calendar === cal
                : selected.is_primary,
            "permission",
          );
          const id = await eventId([
            uid,
            conn.account,
            cal,
            "dday",
            job.dday_id,
          ]);
          expect(!job.event_id || job.event_id === id, "conflict");
          const match = { ...key, generation: job.generation };
          const day = checked(
            await db
              .from("dday_items")
              .select("title,target_date,annual,leap_day_policy")
              .eq("user_id", uid)
              .eq("id", job.dday_id)
              .maybeSingle(),
          );
          expect(
            job.removing ? !day && job.event_id === id : !!day,
            "conflict",
          );
          // Persist the key before POST, even when the HTTP response is lost.
          const claimed = checked(
            await table()
              .update({ calendar_id: cal, event_id: id })
              .match(match)
              .select("generation")
              .maybeSingle(),
          );
          expect(claimed, "conflict");
          await syncDay(api, cal, id, day);
          try {
            await sync(true, job.removing ? id : undefined);
            const ack = checked(
              await (
                job.removing
                  ? table().delete()
                  : table().update({ pending: false })
              )
                .match(match)
                .select("generation")
                .maybeSingle(),
            );
            expect(ack, "conflict");
          } catch (e) {
            if (
              job.removing &&
              e instanceof GoogleError &&
              e.kind === "incomplete"
            )
              throw e;
            throw new GoogleError("reconcile");
          }
          return answer({ ok: true, id });
        }
        const options = { fields: eventFields, sendUpdates: "none" };
        let changed = false;
        let createdId: string | undefined;
        try {
          if (action === "insert" || action === "export") {
            const exporting = action === "export";
            expect(
              typeof b.requestId === "string" &&
                /^[a-f0-9-]{36}$/.test(b.requestId),
            );
            let value = b.value;
            if (exporting) {
              const event = checked(
                await own("events")
                  .eq("id", b.requestId)
                  .eq("source_type", "personal")
                  .maybeSingle(),
              );
              expect(event && event.revision === b.revision, "conflict");
              expect(!event.parent_id && !event.cutoff, "unsupported");
              const exceptions = checked(
                await own("events").eq("parent_id", event.id).limit(1),
              );
              expect(!exceptions?.length, "unsupported");
              const link = checked(
                await own("google_calendar_event_links")
                  .eq("local_id", event.id)
                  .maybeSingle(),
              );
              expect(!link, "linked");
              value = {
                title: event.title,
                location: event.location,
                description: event.description,
                allDay: event.all_day,
                startsAt: event.start_date ?? event.start_at,
                endsAt: event.end_date ?? event.end_at,
                zone: event.timezone,
                rule: event.recurrence_rule ?? undefined,
              };
            }
            const id = await eventId([
              uid,
              conn.account,
              cal,
              action,
              b.requestId,
            ]);
            createdId = id;
            const body = { ...eventBody(value), id };
            try {
              const result = await api(eventPath(cal), options, {
                method: "POST",
                body: JSON.stringify(body),
              });
              expect(result.id === id, "conflict");
            } catch (e) {
              if (!(e instanceof GoogleError && e.status === 409)) throw e;
              const existing = await fetchEvent(id);
              expect(
                Object.keys(eventBody(value, existing)).length === 0,
                "conflict",
              );
            }
            changed = true;
            if (exporting)
              checked(
                await db.from("google_calendar_event_links").insert({
                  user_id: uid,
                  connection_id: connection,
                  calendar_id: cal,
                  local_id: b.requestId,
                  event_id: id,
                }),
              );
          } else {
            const base = await fetchEvent(b.id);
            expect(!project(base).readOnly, "permission");
            expect(base.etag && b.etag === base.etag, "conflict");
            const match = { "If-Match": base.etag };
            if (action === "delete")
              await api(
                eventPath(cal, b.id),
                { sendUpdates: "none" },
                { method: "DELETE", headers: match },
              );
            else {
              expect(
                !base.recurringEventId || b.value.rule === undefined,
                "unsupported",
              );
              const patch = eventBody(b.value, base);
              if (Object.keys(patch).length)
                await api(eventPath(cal, b.id), options, {
                  method: "PATCH",
                  headers: match,
                  body: JSON.stringify(patch),
                });
            }
            changed = true;
          }
          await sync(true);
          return answer({ ok: true, id: createdId });
        } catch (e) {
          if (changed) throw new GoogleError("reconcile");
          throw e;
        }
      } catch (e) {
        const kind = problem(e);
        if (kind === "reauth")
          await db
            .from("google_calendar_connections")
            .update({ problem: kind })
            .eq("user_id", uid);
        else if (cal)
          await db
            .from("google_calendars")
            .update({ problem: kind })
            .eq("user_id", uid)
            .eq("calendar_id", cal);
        throw e;
      }
    });
  } catch (e) {
    return answer({ error: problem(e) });
  }
});
