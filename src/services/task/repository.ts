import { supabase } from "../auth/client";
import { applyChange } from "./logic";
import {
  blank,
  type TaskList,
  type Master,
  type Query,
  type Write,
} from "./model";
import { localClock } from "../../utils/dates";
import type { Accent } from "../../types/domain";

export const pageSize = 50;
export function taskRepository(
  user: string,
  preview: boolean,
  zone: string,
  notify?: (change: Pick<Write, "id" | "day" | "op">) => void,
) {
  const db = __DEV__ && preview ? null : supabase();
  let lists: TaskList[] = [],
    memory: Master[] = [];
  if (__DEV__ && preview) {
    const { previewRecords } =
      require("../../features/today/preview") as typeof import("../../features/today/preview");
    const now = new Date(),
      day = localClock(now, zone).date;
    lists = [
      "개인",
      "업무",
      "공부",
      "운동",
      "여행",
      "쇼핑",
      "건강",
      "기타",
    ].map((name, i) => ({
      name,
      id: i ? String(i) : "personal",
      icon: "☀",
      user_id: user,
      color: "primary" as Accent,
      sort_order: i + 1,
    }));
    memory = previewRecords(day, zone).tasks.map((t) => ({
      ...blank(zone, t.localDate ?? day),
      due_time: t.dueAt ? localClock(new Date(t.dueAt), zone).time : null,
      title: t.title,
      id: t.id,
      user_id: user,
      revision: 1,
      created_at: now.toISOString(),
      priority: t.priority ?? "normal",
      completed_at: t.completed ? now.toISOString() : null,
      exceptions: [],
      cutoff: null,
    }));
  }
  async function readLists() {
    if (!db) return lists;
    const rows: TaskList[] = [];
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await db
        .from("task_lists")
        .select("*")
        .eq("user_id", user)
        .order("sort_order")
        .order("id")
        .range(offset, offset + 99);
      if (error || !data || data.some((d) => d.user_id !== user))
        throw Error("lists");
      rows.push(...(data as TaskList[]));
      if (data.length < 100) break;
    }
    if (!rows.some((r) => r.id === "personal")) throw Error("lists");
    return rows;
  }
  async function page(q: Query, after: string | null) {
    if (!db)
      return memory
        .filter((t) => !after || t.id > after)
        .sort((a, b) => a.id.localeCompare(b.id))
        .slice(0, pageSize);
    const { data, error } = await db.rpc("days_task_page", {
      p_from: q.from,
      p_to: q.to,
      p_scope: q.scope,
      p_after: after,
      p_search: q.search ?? "",
    });
    if (
      error ||
      !Array.isArray(data) ||
      data.some(
        (m) =>
          m.user_id !== user ||
          m.exceptions.some((e: { user_id: string }) => e.user_id !== user),
      )
    )
      throw Error("read");
    return data as Master[];
  }
  async function write(w: Write, replay = false) {
    if (db) {
      const { data, error, status } = await db.rpc(
        replay ? "days_friend_retry_task" : "days_task_write",
        {
          ...(replay ? { p_owner: user } : {}),
          p_id: w.id,
          p_revision: w.revision,
          p_op: w.op,
          p_day: w.day,
          p_data: w.data,
        },
      );
      if (error || data === null)
        throw Error(
          error?.code === "P0002"
            ? "stale"
            : status === 0 || status === 503
              ? "network"
              : "write",
        );
    } else {
      const existing = memory.find((m) => m.id === w.id);
      if ((existing?.revision ?? 0) !== w.revision) throw Error("stale");
      const result = existing
        ? applyChange(existing, w)
        : {
            ...w.data!,
            id: w.id,
            user_id: user,
            revision: 1,
            created_at: new Date().toISOString(),
            cutoff: null,
            exceptions: [],
          };
      memory = memory.filter((m) => m.id !== w.id);
      if (result) memory.push(result);
    }
    notify?.({ id: w.id, day: w.day, op: w.op });
  }
  async function saveList(item: TaskList, isNew: boolean) {
    if (item.user_id !== user) throw Error("account");
    if (!db) {
      if (lists.some((l) => l.name === item.name && l.id !== item.id))
        throw Error("name");
      lists = [...lists.filter((l) => l.id !== item.id), item].sort(
        (a, b) => a.sort_order - b.sort_order,
      );
      return;
    }
    const { id, user_id, ...values } = item;
    const table = db.from("task_lists");
    const query = isNew
      ? table.insert(item)
      : table.update(values).eq("id", id).eq("user_id", user_id);
    const { error } = await query.select("id").single();
    if (error) throw Error(error.code === "23505" ? "name" : "list");
  }
  async function move(source: string, target: string) {
    if (source === "personal" || target === source) throw Error("list");
    if (db) {
      const { error } = await db.rpc("days_task_move_list", {
        source_id: source,
        target_id: target,
      });
      if (error) throw Error("move");
    } else {
      lists = lists.filter((l) => l.id !== source);
      const change = (id: string) => (id === source ? target : id);
      memory = memory.map((m) => ({
        ...m,
        list_id: change(m.list_id),
        exceptions: m.exceptions.map((e) => ({
          ...e,
          list_id: change(e.list_id),
        })),
      }));
    }
  }
  return { readLists, page, write, saveList, move };
}
