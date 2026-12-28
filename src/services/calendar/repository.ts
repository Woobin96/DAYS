import { supabase } from "../auth/client";
import type { CalendarEvent, Accent } from "../../types/domain";
import type { CalendarRepository, Series } from "./types";
import { defaults } from "./types";

export type Row = {
  id: string;
  user_id: string;
  revision: number;
  calendar_id: string;
  title: string;
  category_id: string | null;
  description: string | null;
  location: string | null;
  color: Accent | null;
  start_date: string | null;
  end_date: string | null;
  start_at: string | null;
  end_at: string | null;
  all_day: boolean;
  timezone: string;
  reminder_minutes: number | null;
  recurrence_rule: string | null;
  cutoff: string | null;
  created_at: string;
  updated_at: string;
  original_day: string;
  cancelled: boolean;
  exceptions: Row[];
};
export function decode(row: Row): CalendarEvent {
  return {
    id: row.id,
    userId: row.user_id,
    revision: row.revision,
    sourceId: row.calendar_id,
    title: row.title,
    categoryId: row.category_id ?? undefined,
    description: row.description ?? undefined,
    location: row.location ?? undefined,
    color: row.color ?? undefined,
    startsAt: row.start_date ?? row.start_at!,
    endsAt: row.end_date ?? row.end_at!,
    zone: row.timezone,
    allDay: row.all_day,
    rule: row.recurrence_rule ?? undefined,
    cutoff: row.cutoff ?? undefined,
    reminderMinutes: row.reminder_minutes ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
export function encode(item: CalendarEvent) {
  return {
    title: item.title,
    description: item.description,
    location: item.location,
    color: item.color,
    category_id: item.categoryId,
    timezone: item.zone,
    all_day: item.allDay,
    recurrence_rule: item.rule,
    reminder_minutes: item.reminderMinutes,
    ...(item.allDay
      ? { start_date: item.startsAt, end_date: item.endsAt }
      : { start_at: item.startsAt, end_at: item.endsAt }),
  };
}
export function remoteRepository(userId: string): CalendarRepository {
  const db = supabase();
  return {
    async categories() {
      const { data, error } = await db
        .from("event_categories")
        .select("id,name,color,built_in")
        .eq("user_id", userId)
        .order("name");
      if (error || !data?.length) throw error ?? Error("calendar");
      return data
        .map((row) => ({
          id: row.id,
          name: row.name,
          color: row.color,
          builtIn: row.built_in,
        }))
        .sort(
          (a, b) =>
            Number(b.builtIn) - Number(a.builtIn) ||
            Number(b.id === "personal") - Number(a.id === "personal"),
        );
    },
    async category(item, action) {
      const table = db.from("event_categories");
      const query =
        action === "create"
          ? table.insert({
              id: item.id,
              user_id: userId,
              name: item.name,
              color: item.color,
            })
          : (action === "color"
              ? table.update({ color: item.color })
              : table.delete()
            )
              .eq("id", item.id)
              .eq("user_id", userId);
      const { error } = await query.select("id").single();
      if (error) throw error;
    },
    async range(from, to, zone) {
      const items: Series[] = [];
      let after: string | null = null;
      for (;;) {
        const result = await db.rpc("days_event_page", {
          p_from: from,
          p_to: to,
          p_zone: zone,
          p_after: after,
        });
        if (result.error) throw result.error;
        const rows = result.data as Row[];
        for (const row of rows) {
          if (row.user_id !== userId) throw Error("account");
          items.push({
            ...decode(row),
            exceptions: row.exceptions.map((x) => ({
              day: x.original_day,
              value: x.cancelled ? null : decode(x),
            })),
          });
        }
        if (rows.length < 100) return items;
        after = rows[rows.length - 1].id;
      }
    },
    async write({ id, revision, scope, day, value }) {
      const { data, error } = await db.rpc("days_write_event", {
        p_id: id,
        p_revision: revision,
        p_scope: scope,
        p_day: day,
        p_data: value ? encode(value) : null,
      });
      if (error || !data) throw error ?? Error("save");
    },
  };
}

// The session owns these examples. Preview never calls the remote adapter.
export function previewRepository(seed: CalendarEvent[]): CalendarRepository {
  let items: Series[] = seed.map((e) => ({
    ...e,
    categoryId: "personal",
    exceptions: [],
  }));
  let categories = [...defaults];
  return {
    async range() {
      return items;
    },
    async categories() {
      return categories;
    },
    async category(item, action) {
      if (action === "create" && categories.some((c) => c.name === item.name))
        throw { code: "23505" };
      categories = categories.filter((c) => c.id !== item.id);
      if (action !== "delete") categories.push(item);
      else {
        const clear = (e: CalendarEvent) =>
          e.categoryId === item.id ? { ...e, categoryId: undefined } : e;
        items = items.map((e) => ({
          ...clear(e),
          exceptions: e.exceptions.map((x) => ({
            ...x,
            value: x.value && clear(x.value),
          })),
        }));
      }
    },
    async write({ id, revision, scope, day, value }) {
      const old = items.find((e) => e.id === id);
      if ((old?.revision ?? 0) !== revision) throw { code: "P0002" };
      const next = items.filter((e) => e.id !== id);
      if (old && scope === "one") {
        next.push({
          ...old,
          revision: revision + 1,
          exceptions: [
            ...old.exceptions.filter((x) => x.day !== day),
            { day, value },
          ],
        });
      } else {
        if (old && scope === "future")
          next.push({
            ...old,
            cutoff: day,
            revision: revision + 1,
            exceptions: old.exceptions.filter((x) => x.day < day),
          });
        if (value)
          next.push({
            ...value,
            id: scope === "future" ? value.id : id,
            revision: scope === "future" ? 1 : revision + 1,
            cutoff: scope === "all" ? old?.cutoff : undefined,
            exceptions: [],
          });
      }
      items = next;
    },
  };
}
