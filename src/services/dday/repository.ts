import { randomUUID } from "expo-crypto";
import { supabase } from "../auth/client";
import type { DayItem, DayChange } from "./model";
import type { Photo } from "./images";
import { validate } from "./calculate";

export function dayRepository(
  user: string,
  preview: boolean,
  onChange?: (event: DayChange) => void,
) {
  const db = __DEV__ && preview ? null : supabase();
  const bucket = db?.storage.from("dday-images");
  const urls = new Map<string, { url: string; expires: number }>();
  let memory: DayItem[] = [];
  if (__DEV__ && preview) {
    const { initialDay } = require("./model") as typeof import("./model");
    const { localClock, shiftDay } =
      require("../../utils/dates") as typeof import("../../utils/dates");
    const { swatches } =
      require("../../theme/tokens") as typeof import("../../theme/tokens");
    const zone = (require("../../constants/brand.json") as { zone: string })
      .zone;
    memory = [
      {
        ...initialDay(
          "trip",
          user,
          shiftDay(localClock(new Date(), zone).date, 3),
          swatches[0],
        ),
        category: "여행",
        icon: "✈",
        title: "제주 여행",
        revision: 1,
        is_pinned: true,
      },
    ];
  }
  const owns = (path: string) => path.startsWith(user + "/");
  async function clean(path: string) {
    if (!db || !bucket || !owns(path)) return;
    urls.delete(path);
    try {
      const result = await bucket.remove([path]);
      if (!result.error)
        await db
          .from("dday_image_jobs")
          .delete()
          .eq("user_id", user)
          .eq("path", path);
    } catch {
      /* Deferred until the next session. */
    }
  }
  async function cleanup() {
    if (!db) return;
    const { data } = await db
      .from("dday_image_jobs")
      .select("path")
      .eq("user_id", user)
      .lt("created_at", new Date(Date.now() - 3600000).toISOString())
      .limit(20);
    for (const job of data ?? []) await clean(job.path);
  }
  async function image(path: string, refresh = false) {
    if (!bucket) return path;
    if (!owns(path)) throw Error("access");
    const cached = urls.get(path);
    if (!refresh && cached && cached.expires > Date.now()) return cached.url;
    const { data, error } = await bucket.createSignedUrl(path, 900);
    if (error || !data) throw Error("image");
    urls.set(path, { url: data.signedUrl, expires: Date.now() + 840000 });
    return data.signedUrl;
  }
  async function read() {
    if (!db) return memory;
    const rows: DayItem[] = [];
    for (;;) {
      let query = db
        .from("dday_items")
        .select("*")
        .eq("user_id", user)
        .order("id")
        .limit(100);
      if (rows.length) query = query.gt("id", rows[rows.length - 1].id);
      const { data, error } = await query;
      if (error || !data || data.some((r) => r.user_id !== user))
        throw Error("read");
      rows.push(...(data as DayItem[]));
      if (data.length < 100) return rows;
    }
  }
  async function save(
    item: DayItem,
    photo?: Photo,
    copy?: string,
    flagsOnly = false,
  ) {
    const problem = validate(item);
    if (problem || user !== item.user_id) throw Error(problem ?? "access");
    const { id, user_id, created_at, updated_at, revision, ...payload } = item;
    let uploaded: string | undefined;
    if (db && bucket && (photo || copy)) {
      uploaded = user + "/" + id + "/" + randomUUID() + ".jpg";
      const { error } = await db
        .from("dday_image_jobs")
        .insert({ user_id, path: uploaded });
      if (error) throw Error("upload");
      try {
        const result = photo
          ? await bucket.upload(uploaded, photo.bytes, {
              contentType: "image/jpeg",
              upsert: false,
            })
          : await bucket.copy(copy!, uploaded);
        if (result.error) throw result.error;
        payload.background_image_path = uploaded;
      } catch {
        await clean(uploaded);
        throw Error("upload");
      }
    }
    let result: DayItem;
    if (db) {
      const table = db.from("dday_items");
      const request =
        revision === 0
          ? table.insert({ ...payload, id, user_id })
          : table
              .update(
                flagsOnly
                  ? {
                      is_featured: item.is_featured,
                      is_pinned: item.is_pinned,
                      show_in_calendar: item.show_in_calendar,
                    }
                  : payload,
              )
              .eq("user_id", user)
              .eq("id", id)
              .eq("revision", revision);
      const { data, error, status } = await request.select().single();
      if (error || !data) {
        // A lost response can mean the row committed. Only remove confirmed rejected uploads.
        if (uploaded && status >= 400 && status < 500) await clean(uploaded);
        throw Error(error?.code === "PGRST116" ? "stale" : "save");
      }
      result = data as DayItem;
    } else {
      const now = new Date().toISOString();
      result = {
        ...item,
        revision: revision + 1,
        created_at: created_at || now,
        updated_at: now,
        background_image_path: photo?.uri ?? copy ?? item.background_image_path,
      };
      memory = [
        ...memory
          .filter((r) => r.id !== id)
          .map((r) =>
            result.is_featured && r.is_featured
              ? { ...r, is_featured: false, revision: r.revision + 1 }
              : r,
          ),
        result,
      ];
    }
    onChange?.({ kind: "saved", id, revision: result.revision });
    return result;
  }
  async function remove(item: DayItem) {
    if (db) {
      const { error } = await db
        .from("dday_items")
        .delete()
        .eq("user_id", user)
        .eq("id", item.id)
        .eq("revision", item.revision)
        .select("id")
        .single();
      if (error) throw Error("delete");
      if (item.background_image_path) await clean(item.background_image_path);
    } else memory = memory.filter((r) => r.id !== item.id);
    onChange?.({ kind: "deleted", id: item.id, revision: item.revision });
  }
  async function reorder(ids: string[]) {
    if (!db) {
      memory = memory.map((d) => ({
        ...d,
        sort_order: ids.indexOf(d.id) + 1,
        revision: d.revision + 1,
      }));
      return;
    }
    const { error } = await db.rpc("days_order_ddays", { ids });
    if (error) throw Error("order");
  }
  return { read, save, remove, reorder, image, cleanup, clean };
}
