export class GoogleError extends Error {
  kind: string;
  status: number;
  constructor(kind: string, status = 0) {
    super(kind);
    this.kind = kind;
    this.status = status;
  }
}
export function classify(status: number, reason = "") {
  if (status === 429 || /rateLimit|quota|usageLimits|dailyLimit/i.test(reason))
    return "limit";
  if (status >= 500) return "upstream";
  return (
    (
      {
        400: "invalid",
        401: "reauth",
        403: "permission",
        404: "missing",
        409: "conflict",
        410: "gone",
        412: "conflict",
      } as Record<number, string>
    )[status] ?? "invalid"
  );
}
export async function request(
  url: string,
  init: RequestInit = {},
  retry = true,
) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(12000),
        redirect: "error",
      });
      const body = r.status === 204 ? {} : await r.json().catch(() => null);
      if (r.ok && body) return body;
      const kind =
        body?.error === "invalid_grant"
          ? "reauth"
          : classify(r.status, body?.error?.errors?.[0]?.reason ?? body?.error);
      throw new GoogleError(kind, r.status);
    } catch (err) {
      const e = err instanceof GoogleError ? err : new GoogleError("network");
      if (
        !retry ||
        i >= 2 ||
        !["network", "upstream", "limit"].includes(e.kind)
      )
        throw e;
      await new Promise((r) =>
        setTimeout(r, 350 * 2 ** i + Math.random() * 300),
      );
    }
  }
}
export const root = "https://www.googleapis.com/calendar/v3";
export type Call = (
  path: string,
  params: Record<string, string>,
  options?: RequestInit,
) => Promise<any>;
export const eventPath = (cal: string, id?: string) =>
  "/calendars/" +
  encodeURIComponent(cal) +
  "/events" +
  (id ? "/" + encodeURIComponent(id) : "");
export const calendarFields =
  "id,summary,summaryOverride,backgroundColor,timeZone,primary,accessRole";
export const eventFields =
  "id,summary,description,location,start,end,recurrence,recurringEventId,originalStartTime,status,updated,etag,locked,eventType";
export async function pages(
  api: Call,
  path: string,
  params: Record<string, string>,
) {
  const items = [];
  let pageToken: string | undefined;
  const seen = new Set<string>();
  do {
    const data = await api(path, pageToken ? { ...params, pageToken } : params);
    if (data.items && !Array.isArray(data.items))
      throw new GoogleError("invalid");
    items.push(...(data.items ?? []));
    pageToken = data.nextPageToken;
    if (!pageToken)
      return { items, cursor: data.nextSyncToken as string | undefined };
    if (seen.has(pageToken) || seen.size >= 99) throw new GoogleError("large");
    seen.add(pageToken);
  } while (pageToken);
  throw new GoogleError("invalid");
}
export async function calendars(api: Call) {
  const { items } = await pages(api, "/users/me/calendarList", {
    maxResults: "250",
    showHidden: "true",
    fields: "nextPageToken,items(" + calendarFields + ")",
  });
  return items.map((c) => ({
    id: c.id as string,
    name: String(c.summaryOverride || c.summary || c.id),
    zone: c.timeZone || "UTC",
    color: /^#[a-f0-9]{6}$/i.test(c.backgroundColor)
      ? c.backgroundColor
      : "#4285F4",
    primary: !!c.primary,
    role: c.accessRole || "none",
  }));
}
export const writable = (role: string) => role === "writer" || role === "owner";
export const shift = (day: string, n: number) =>
  new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
export type WindowRange = { start: string; end: string };
function bounds(w: WindowRange) {
  if (
    ![w.start, w.end].every(
      (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)),
    ) ||
    w.start >= w.end ||
    w.end > shift(w.start, 500)
  )
    throw new GoogleError("invalid");
  return {
    timeMin: shift(w.start, -2) + "T00:00:00Z",
    timeMax: shift(w.end, 2) + "T00:00:00Z",
  };
}
type When = { date?: string; dateTime?: string; timeZone?: string };
export type GoogleEvent = {
  id: string;
  etag: string;
  summary?: string;
  location?: string;
  description?: string;
  start: When;
  end: When;
  recurrence?: string[];
  recurringEventId?: string;
  originalStartTime?: When;
  status?: string;
  updated?: string;
  locked?: boolean;
  eventType?: string;
};
export function project(e: GoogleEvent) {
  if (
    !e.id ||
    !e.etag ||
    !(e.start?.date || e.start?.dateTime) ||
    !(e.end?.date || e.end?.dateTime)
  )
    throw new GoogleError("invalid");
  const when = (v: When) =>
    v.date ? { date: v.date } : { dateTime: v.dateTime, timeZone: v.timeZone };
  const first = e.start.date ?? shift(e.start.dateTime!.slice(0, 10), -2);
  const last = e.end.date
    ? shift(e.end.date, -1)
    : shift(e.end.dateTime!.slice(0, 10), 2);
  return {
    id: e.id,
    etag: e.etag,
    summary: e.summary,
    description: e.description,
    location: e.location,
    start: when(e.start),
    end: when(e.end),
    status: e.status,
    updated: e.updated,
    recurrence: e.recurrence,
    recurringEventId: e.recurringEventId,
    original: e.originalStartTime?.date ?? e.originalStartTime?.dateTime,
    readOnly: !!e.locked || !!(e.eventType && e.eventType !== "default"),
    first,
    last,
  };
}
export type CacheEvent = ReturnType<typeof project>;
export async function instances(api: Call, cal: string, w: WindowRange) {
  const { items } = await pages(api, eventPath(cal), {
    ...bounds(w),
    singleEvents: "true",
    showDeleted: "false",
    maxResults: "1000",
    fields: "nextPageToken,items(" + eventFields + ")",
  });
  const rows = new Map<string, CacheEvent>();
  for (const e of items)
    if (e.status !== "cancelled") {
      const row = project(e);
      rows.set(
        row.recurringEventId && row.original
          ? row.recurringEventId + "/" + row.original
          : row.id,
        row,
      );
    }
  return [...rows.values()];
}
// A non-expanded change feed invalidates the bounded instance projection. Never use
// a range filter with a syncToken, or persist a cursor from an intermediate page.
export async function synchronize(
  api: Call,
  cal: string,
  today: string,
  previous?: WindowRange & { cursor: string },
  force = false,
) {
  const full = { start: shift(today, -90), end: shift(today, 366) };
  const current =
    previous && previous.start <= today && previous.end > shift(today, 335)
      ? previous
      : undefined;
  const window = current ? { start: current.start, end: current.end } : full;
  const feed = (token?: string) =>
    pages(api, eventPath(cal), {
      singleEvents: "false",
      showDeleted: "true",
      maxResults: "1000",
      fields: "nextPageToken,nextSyncToken,items(id,status,updated,etag)",
      ...(token ? { syncToken: token } : bounds(window)),
    });
  let result;
  let rebuild = force || !current;
  try {
    result = await feed(current?.cursor);
  } catch (e) {
    if (!(e instanceof GoogleError && e.status === 410 && current)) throw e;
    result = await feed();
    rebuild = true;
  }
  if (!result.cursor) throw new GoogleError("incomplete");
  const rows =
    rebuild || result.items.length
      ? await instances(api, cal, window)
      : undefined;
  return { ...window, rows, cursor: result.cursor };
}
export type Input = {
  title: string;
  description?: string;
  location?: string;
  allDay: boolean;
  startsAt: string;
  endsAt: string;
  zone: string;
  rule?: string;
};
export function eventBody(value: Input, base?: GoogleEvent) {
  const { title, startsAt, endsAt, zone, allDay, rule } = value;
  if (
    typeof title !== "string" ||
    !title.trim() ||
    title.length > 1024 ||
    typeof zone !== "string" ||
    typeof allDay !== "boolean" ||
    !(Date.parse(endsAt) > Date.parse(startsAt))
  )
    throw new GoogleError("invalid");
  const body: Record<string, unknown> = {};
  for (const [key, v] of Object.entries({
    summary: title,
    description: value.description ?? "",
    location: value.location ?? "",
  })) {
    if (typeof v !== "string") throw new GoogleError("invalid");
    if (base && !base.summary && key === "summary" && v === "(제목 없음)")
      continue;
    if (!base || v !== (base[key as keyof GoogleEvent] ?? "")) body[key] = v;
  }
  for (const [key, at] of [
    ["start", startsAt],
    ["end", endsAt],
  ] as const) {
    if (
      allDay
        ? !/^\d{4}-\d{2}-\d{2}$/.test(at)
        : !/^\d{4}-\d{2}-\d{2}T.+(?:Z|[+-]\d\d:\d\d)$/.test(at)
    )
      throw new GoogleError("invalid");
    const t = base?.[key];
    if (
      t &&
      (allDay
        ? t.date === at
        : t.dateTime && Date.parse(t.dateTime) === Date.parse(at))
    )
      continue;
    body[key] = allDay ? { date: at } : { dateTime: at, timeZone: zone };
  }
  if (rule !== undefined) {
    if (
      rule &&
      !/^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;INTERVAL=[1-9]\d{0,2})?(;BYDAY=(MO|TU|WE|TH|FR|SA|SU)(,(MO|TU|WE|TH|FR|SA|SU))*)?(;COUNT=[1-9]\d{0,3}|;UNTIL=\d{8}(T\d{6}Z)?)?$/.test(
        rule,
      )
    )
      throw new GoogleError("unsupported");
    const next = rule ? ["RRULE:" + rule] : [];
    if (JSON.stringify(next) !== JSON.stringify(base?.recurrence ?? []))
      body.recurrence = next;
  }
  return body;
}
