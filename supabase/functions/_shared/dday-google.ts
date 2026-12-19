import { GoogleError, eventPath, type Call } from "./google.ts";

export type GoogleDay = {
  title: string;
  target_date: string;
  annual: boolean;
  leap_day_policy: "feb28" | "mar01";
};

export function dayBody(day: GoogleDay) {
  const start = day.target_date;
  const end = new Date(start + "T00:00:00Z");
  if (
    !Number.isFinite(end.getTime()) ||
    end.toISOString().slice(0, 10) !== start ||
    start === "9999-12-31"
  )
    throw new GoogleError("invalid");
  end.setUTCDate(end.getUTCDate() + 1);
  // The last of Feb 28/29 or the first of Feb 29/Mar 1 follows DAYS' leap policy.
  const annual = !start.endsWith("-02-29")
    ? "FREQ=YEARLY"
    : day.leap_day_policy === "feb28"
      ? "FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1"
      : "FREQ=YEARLY;BYYEARDAY=60";
  return {
    summary: day.title,
    start: { date: start },
    end: { date: end.toISOString().slice(0, 10) },
    recurrence: day.annual ? ["RRULE:" + annual] : [],
  };
}

const fields =
  "id,status,etag,summary,start,end,recurrence,extendedProperties/private,locked,eventType,recurringEventId";
export async function syncDay(
  api: Call,
  calendar: string,
  id: string,
  day: GoogleDay | null,
) {
  const path = eventPath(calendar, id);
  const options = { fields, sendUpdates: "none" };
  const desired = day && dayBody(day);
  function verify(item: any) {
    if (
      item?.id !== id ||
      item.extendedProperties?.private?.daysDday !== id ||
      item.recurringEventId ||
      item.locked ||
      (item.eventType && item.eventType !== "default") ||
      !item.etag ||
      item.status === "cancelled"
    )
      throw new GoogleError("conflict");
  }
  function matches(item: any) {
    return (
      desired &&
      item.summary === desired.summary &&
      item.start?.date === desired.start.date &&
      item.end?.date === desired.end.date &&
      JSON.stringify(item.recurrence ?? []) ===
        JSON.stringify(desired.recurrence)
    );
  }
  async function read() {
    try {
      const item = await api(path, { fields });
      if (item?.status === "cancelled" && item.id === id) return null;
      verify(item);
      return item;
    } catch (e) {
      if (e instanceof GoogleError && [404, 410].includes(e.status))
        return null;
      throw e;
    }
  }
  let base = await read();
  if (!desired) {
    if (base) {
      try {
        await api(
          path,
          { sendUpdates: "none" },
          { method: "DELETE", headers: { "If-Match": base.etag } },
        );
      } catch (e) {
        // A concurrent deletion is safe only if this exact event is gone.
        if (!(e instanceof GoogleError && [404, 410].includes(e.status)))
          throw e;
      }
    }
    // Also check dates outside the bounded calendar snapshot.
    if (await read()) throw new GoogleError("incomplete");
    return;
  }
  if (!base) {
    try {
      const item = await api(eventPath(calendar), options, {
        method: "POST",
        body: JSON.stringify({
          ...desired,
          id,
          reminders: { useDefault: false },
          extendedProperties: { private: { daysDday: id } },
        }),
      });
      verify(item);
      if (!matches(item)) throw new GoogleError("incomplete");
      return;
    } catch (e) {
      if (!(e instanceof GoogleError && e.status === 409)) throw e;
      base = await read();
      if (!base) throw new GoogleError("conflict");
    }
  }
  if (matches(base)) return;
  const result = await api(path, options, {
    method: "PATCH",
    headers: { "If-Match": base.etag },
    body: JSON.stringify(desired),
  });
  verify(result);
  if (!matches(result)) throw new GoogleError("incomplete");
}

export function assertDayRemoved(
  rows: readonly { id: string; recurringEventId?: string }[] | undefined,
  id: string,
) {
  if (!rows || rows.some((row) => row.id === id || row.recurringEventId === id))
    throw new GoogleError("incomplete");
}
