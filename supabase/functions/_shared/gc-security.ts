import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { GoogleError, request, root, type Call } from "./google.ts";

export function env(key: string) {
  const v = Deno.env.get(key);
  if (!v) throw new GoogleError("setup");
  return v;
}
const auth = {
  persistSession: false,
  autoRefreshToken: false,
  detectSessionInUrl: false,
};
export const adminClient = () =>
  createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth });
export type Database = ReturnType<typeof adminClient>;
export async function identity(req: Request) {
  const authorization = req.headers.get("authorization") ?? "";
  if (!/^Bearer [^\s]+$/i.test(authorization)) throw new GoogleError("session");
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    auth,
    global: { headers: { Authorization: authorization } },
  });
  const token = authorization.slice(7);
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new GoogleError("session");
  const p = await db
    .from("profiles")
    .select("id")
    .eq("id", data.user.id)
    .single();
  if (p.error || p.data.id !== data.user.id) throw new GoogleError("session");
  const sid = JSON.parse(
    atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
  ).session_id;
  if (!sid) throw new GoogleError("session");
  return { uid: data.user.id, sid };
}
export function checked<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw new GoogleError("database");
  return r.data;
}
const encoder = new TextEncoder();
const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const encode = (v: Uint8Array) => btoa(String.fromCharCode(...v));
const web64 = (v: Uint8Array) =>
  encode(v).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const random = () => web64(crypto.getRandomValues(new Uint8Array(32)));
export async function hash(s: string) {
  return web64(
    new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(s))),
  );
}
export async function eventId(parts: string[]) {
  const buf = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      encoder.encode(JSON.stringify(parts)),
    ),
  );
  return (
    "da" + Array.from(buf, (v) => v.toString(16).padStart(2, "0")).join("")
  );
}
async function key() {
  const raw = bytes(env("GC_TOKEN_KEY"));
  if (raw.length !== 32) throw new GoogleError("setup");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}
export async function seal(context: string, value: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(context) },
    await key(),
    encoder.encode(JSON.stringify(value)),
  );
  return encode(iv) + "." + encode(new Uint8Array(encrypted));
}
export async function unseal(context: string, cipher: string) {
  const [iv, data] = cipher.split(".");
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes(iv), additionalData: encoder.encode(context) },
    await key(),
    bytes(data),
  );
  return JSON.parse(new TextDecoder().decode(plain));
}
export const redirect = () =>
  env("SUPABASE_URL") + "/functions/v1/google-calendar-callback";
export const scopes = ["calendar.calendarlist.readonly", "calendar.events"].map(
  (s) => "https://www.googleapis.com/auth/" + s,
);
export type Token = { access: string; refresh: string; expires: number };
export async function grant(
  fields: Record<string, string>,
  previous?: Token,
): Promise<Token> {
  const v = await request(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      body: new URLSearchParams({
        client_id: env("GC_CLIENT_ID"),
        client_secret: env("GC_CLIENT_SECRET"),
        ...fields,
      }),
    },
    fields.grant_type === "refresh_token",
  );
  if (
    !v.access_token ||
    ((fields.grant_type === "authorization_code" || v.scope) &&
      !scopes.every((s) => v.scope?.split(" ").includes(s)))
  )
    throw new GoogleError("reauth");
  return {
    access: v.access_token,
    refresh: v.refresh_token || previous?.refresh || "",
    expires: Date.now() + Number(v.expires_in ?? 3600) * 1000,
  };
}
export function googleCall(bearer: (force: boolean) => Promise<string>): Call {
  return async (path, params, options = {}) => {
    for (let i = 0; ; i++) {
      const token = await bearer(!!i);
      try {
        return await request(
          root + path + "?" + new URLSearchParams(params),
          {
            ...options,
            headers: {
              ...options.headers,
              Authorization: "Bearer " + token,
              "Content-Type": "application/json",
            },
          },
          !options.method ||
            options.method === "GET" ||
            options.method === "POST",
        );
      } catch (e) {
        if (i || !(e instanceof GoogleError && e.status === 401)) throw e;
      }
    }
  };
}
export async function leased<T>(
  db: Database,
  uid: string,
  job: (commit: (op: string, body?: unknown) => Promise<void>) => Promise<T>,
) {
  const ticket = crypto.randomUUID();
  if (!checked(await db.rpc("days_gc_lock", { owner_id: uid, ticket })))
    throw new GoogleError("busy");
  const commit = async (op: string, body: unknown = {}) => {
    checked(
      await db.rpc("days_gc_commit", { owner_id: uid, ticket, op, body }),
    );
  };
  try {
    return await job(commit);
  } finally {
    await db
      .from("google_calendar_locks")
      .delete()
      .eq("user_id", uid)
      .eq("lease", ticket);
  }
}
export async function revoke(
  db: Database,
  uid: string,
  commit: (op: string) => Promise<void>,
) {
  const row = checked(
    await db
      .from("google_calendar_vault")
      .select("cipher")
      .eq("user_id", uid)
      .maybeSingle(),
  );
  if (row) {
    const token: Token = await unseal(uid + ":tokens", row.cipher);
    const response = await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      body: new URLSearchParams({ token: token.refresh }),
      signal: AbortSignal.timeout(12000),
      redirect: "error",
    });
    if (
      !response.ok &&
      !(
        response.status === 400 &&
        (await response.json().catch(() => ({}))).error === "invalid_token"
      )
    )
      throw new GoogleError("revoke");
  }
  await commit("disconnect");
}
