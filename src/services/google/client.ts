import { Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { randomUUID } from "expo-crypto";
import { storage } from "@/storage/session";
import { supabase } from "../auth/client";
import {
  empty,
  occurrence,
  type State,
  type RemoteCalendar,
  type CacheEvent,
  type Connection,
  type EventLink,
  type DayLink,
} from "./model";

export async function googleRequest(body: Record<string, unknown>) {
  const { data, error } = await supabase().functions.invoke("google-calendar", {
    body,
  });
  if (error || !data)
    throw Error(error?.context?.status === 404 ? "setup" : "network");
  if (data.error) throw Error(data.error);
  return data;
}
export async function rows<T>(
  table: string,
  user: string,
  columns: string,
  order: string,
  connection?: string,
  range?: [string, string],
) {
  const result: T[] = [];
  for (;;) {
    let query = supabase()
      .from(table)
      .select("user_id," + columns, { count: "exact" })
      .eq("user_id", user);
    if (connection) query = query.eq("connection_id", connection);
    if (range)
      query = query.lt("first_day", range[1]).gte("last_day", range[0]);
    if (table === "google_calendar_events") query = query.order("calendar_id");
    const { data, error, count } = await query
      .order(order)
      .range(result.length, result.length + 199);
    if (
      table === "google_calendar_connections" &&
      ["42P01", "PGRST205"].includes(error?.code ?? "")
    )
      throw Error("setup");
    if (error || !data) throw Error("database");
    for (const item of data as unknown as ({ user_id: string } & T)[]) {
      if (item.user_id !== user) throw Error("session");
      const { user_id, ...safe } = item;
      result.push(safe as T);
    }
    if (count === null ? data.length < 200 : count === result.length)
      return result;
    if (!data.length || (count !== null && count < result.length))
      throw Error("incomplete");
  }
}
export async function loadState(user: string): Promise<State> {
  const [connection] = await rows<Connection>(
    "google_calendar_connections",
    user,
    "id,account,default_calendar,auto_sync,problem",
    "id",
  );
  if (!connection) return empty;
  const [dayLinks, calendars, links] = await Promise.all([
    rows<DayLink>(
      "google_dday_links",
      user,
      "dday_id,calendar_id,event_id,generation,pending,removing",
      "dday_id",
      connection.id,
    ).catch(() => undefined),
    rows<RemoteCalendar>(
      "google_calendars",
      user,
      "calendar_id,name,color,is_primary,zone,role,selected,last_success,problem,window_start,window_end",
      "calendar_id",
      connection.id,
    ),
    rows<EventLink>(
      "google_calendar_event_links",
      user,
      "local_id,calendar_id,event_id",
      "local_id",
      connection.id,
    ),
  ]);
  return { connection, calendars, links, dayLinks, daySetupError: !dayLinks };
}
export async function cached(
  user: string,
  state: State,
  start: string,
  end: string,
) {
  if (!state.connection) return [];
  const events = await rows<{ calendar_id: string; payload: CacheEvent }>(
    "google_calendar_events",
    user,
    "calendar_id,payload",
    "event_id",
    state.connection.id,
    [start, end],
  );
  const map = new Map(
    state.calendars.filter((c) => c.selected).map((c) => [c.calendar_id, c]),
  );
  return events.flatMap((e) => {
    const c = map.get(e.calendar_id);
    return c ? [occurrence(user, c, e.payload)] : [];
  });
}
const web = Platform.OS === "web";
const nonceKey = (id: string) => "days.gc." + id;
export async function clearProof(id: string) {
  if (web) sessionStorage.removeItem(nonceKey(id));
  else await storage.removeItem(nonceKey(id));
}
export async function connect(id: string) {
  const proof = randomUUID();
  const target = web ? window.location.origin + "/my" : "days://my";
  const { url } = await googleRequest({ action: "start", proof, target });
  if (new URL(url).origin !== "https://accounts.google.com")
    throw Error("setup");
  if (web) {
    sessionStorage.setItem(nonceKey(id), proof);
    window.location.assign(url);
    return;
  }
  await storage.setItem(nonceKey(id), proof);
  const result = await WebBrowser.openAuthSessionAsync(url, target);
  if (result.type !== "success" || result.url.split("?")[0] !== target)
    throw Error("denied");
  return new URL(result.url).searchParams.get("gc") ?? "denied";
}
export async function finish(id: string, ticket: string) {
  const proof = web
    ? sessionStorage.getItem(nonceKey(id))
    : await storage.getItem(nonceKey(id));
  if (ticket === "denied") {
    await clearProof(id);
    throw Error("denied");
  }
  if (!proof || !/^[\w-]{43}$/.test(ticket)) throw Error("expired");
  await googleRequest({ action: "finish", ticket, proof });
  await clearProof(id);
}
