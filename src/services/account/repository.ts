import { loadState, rows } from "../google/client";
import type { CacheEvent } from "../google/model";
import { supabase, redirect } from "../auth/client";
import type { Account } from "../auth/actions";
import type { Settings } from "./settings";
import {
  sanitize,
  tables,
  type Table,
  type Archive,
  type RecordData,
} from "./export";
import { viewOptions } from "@/storage/account";
export async function checkOwner(id: string) {
  const db = supabase();
  const { data, error } = await db.auth.getUser();
  if (error || data.user.id !== id) throw Error("owner");
  const profile = await db
    .from("profiles")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (profile.error || profile.data?.id !== id) throw Error("session");
  return db;
}
export async function editProfile(
  id: string,
  nickname: string,
  avatar_url: string | null,
) {
  const db = await checkOwner(id);
  const { data, error } = await db
    .from("profiles")
    .update({ nickname: nickname.trim(), avatar_url })
    .eq("id", id)
    .select("id,nickname,avatar_url")
    .single();
  if (error || data.id !== id) throw Error("profile");
  return {
    nickname: data.nickname as string,
    avatar_url: data.avatar_url as string | null,
  };
}
export async function changeEmail(id: string, email: string) {
  const db = await checkOwner(id);
  const { error } = await db.auth.updateUser(
    { email: email.trim() },
    { emailRedirectTo: redirect() },
  );
  if (error) throw error;
}
export async function markRead(id: string, kind: string, version: string) {
  const db = await checkOwner(id);
  const { error } = await db
    .from("user_consents")
    .insert({ kind, version, decision: "read" });
  if (error) throw error;
}
export async function removal(id: string, code?: string, confirm?: string) {
  const db = await checkOwner(id);
  const { data, error } = await db.functions.invoke("delete-account", {
    body: code ? { action: "delete", code, confirm } : { action: "send" },
  });
  if (error || data?.result !== (code ? "deleted" : "sent"))
    throw Error("removal");
}
export async function archive(
  account: Account,
  settings: Settings,
  theme: string,
) {
  const { id, nickname, email, provider, avatar_url } = account;
  const db = await checkOwner(id);
  const result: Archive = {
    profile: [{ nickname, email, provider, hasImage: !!avatar_url }],
    settings: [
      { ...settings, theme, language: "ko", ...(await viewOptions(id)) },
    ],
  };
  await Promise.all(
    (Object.keys(tables) as Table[]).map(async (table) => {
      const rows: RecordData[] = [];
      const fields =
        "user_id,id," +
        tables[table] +
        (table === "events" ? ",calendar_id,category_id,parent_id" : "");
      for (;;) {
        let query = db
          .from(table)
          .select(fields, { count: "exact" })
          .eq("user_id", id)
          .order("id");
        if (table === "task_occurrences") query = query.order("original_date");
        const { error, data, count } = await query.range(
          rows.length,
          rows.length + 199,
        );
        if (error || !data) throw Error("read");
        rows.push(...sanitize(table, data as unknown as RecordData[], id));
        if (count === null ? data.length < 200 : rows.length === count) break;
        if (data.length === 0 || (count !== null && rows.length > count))
          throw Error("incomplete");
      }
      result[table] = rows;
    }),
  );
  const { connection, calendars } = await loadState(id).catch((error) => {
    if (error instanceof Error && error.message === "setup")
      return { connection: null, calendars: [] };
    throw error;
  });
  result.googleAccount = connection
    ? [{ account: connection.account, auto_sync: connection.auto_sync }]
    : [];
  result.googleCalendars = calendars.map((c) => ({
    name: c.name,
    zone: c.zone,
    role: c.role,
    selected: c.selected,
    last_success: c.last_success,
    default: connection?.default_calendar === c.calendar_id,
  }));
  result.googleEvents = connection
    ? (
        await rows<{ calendar_id: string; payload: CacheEvent }>(
          "google_calendar_events",
          id,
          "calendar_id,payload",
          "event_id",
          connection.id,
        )
      ).map(({ calendar_id, payload: e }) => ({
        calendar: calendars.find((c) => c.calendar_id === calendar_id)?.name,
        title: e.summary,
        description: e.description,
        location: e.location,
        start_at: e.start.date ?? e.start.dateTime,
        end_at: e.end.date ?? e.end.dateTime,
        all_day: !!e.start.date,
        timezone: e.start.timeZone,
        original_date: e.original,
        status: e.status,
        updated_at: e.updated,
      }))
    : [];
  await checkOwner(id);
  return result;
}
