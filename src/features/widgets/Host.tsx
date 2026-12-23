import { usePreferredZone } from "../notifications/Host";
import type { WidgetSnapshotV1 } from "./schema";
import { useEffect, useRef, useEffectEvent } from "react";
import { useDays } from "../dday/Store";
import { useCalendar } from "../calendar/Store";
import { useSettings } from "../account/Settings";
import { useTasks, useTaskRange } from "../task/Store";
import { useGoogle } from "../google/Store";
import { calculate, featured } from "@/services/dday/calculate";
import { advance, fields } from "@/services/calendar/dates";
import { priorities } from "@/services/task/model";
import { shiftDay, validDay } from "@/utils/dates";
import { dark } from "@/theme/tokens";
import { widgets } from "./bridge";
import { useGlobalSearchParams, usePathname, useRouter } from "expo-router";

export function WidgetHost() {
  const cal = useCalendar(),
    days = useDays(),
    tasks = useTasks(),
    google = useGoogle();
  const today = days.today,
    list = useTaskRange(today, shiftDay(today, 8), "date");
  const monday = useSettings().value.monday;
  const friendZone = usePreferredZone();
  const { range, userId, preview, zone } = cal;
  useEffect(() => {
    if (preview || !widgets) return;
    if (cal.failure || days.failed || list.failed) {
      widgets.failed(userId);
      return;
    }
    if (
      !days.items ||
      !list.rows ||
      list.loading ||
      tasks.pending ||
      !cal.categories.length ||
      !google.ready
    )
      return;
    let active = true;
    const items = days.items,
      rows = list.rows;
    const timer = setTimeout(async () => {
      try {
        const from = advance(today.slice(0, 8) + "01", "month", -1),
          to = advance(from, "month", 3);
        const occurrences = await range(from, to);
        const events = occurrences
          .filter((e) => !e.linked)
          .map((e) => {
            const time = fields(e, zone);
            return {
              id: e.id,
              original: e.originalDay,
              source: e.sourceId,
              title: e.title.slice(0, 150),
              from: time.start,
              startMs: e.allDay ? undefined : Date.parse(e.startsAt),
              endMs: e.allDay ? undefined : Date.parse(e.endsAt),
              to: e.allDay
                ? time.end
                : time.to === "00:00"
                  ? shiftDay(time.end, -1)
                  : time.end,
              time: e.allDay ? "" : time.from,
              color: e.google?.color ?? dark[e.color ?? "primary"],
            };
          })
          .sort((a, b) => a.time.localeCompare(b.time));
        const dates: WidgetSnapshotV1["dates"] = {};
        for (let i = 0; i < 8; i++) {
          const date = shiftDay(today, i);
          const cards = items
            .map((item) => calculate(item, date))
            .sort(
              (a, b) =>
                Number(b.item.is_pinned) - Number(a.item.is_pinned) ||
                a.item.sort_order - b.item.sort_order,
            );
          dates[date] = {
            hero: featured(cards, date)?.item.id,
            celebrating: cards.some((c) => !!c.today),
            days: cards.map((c) => ({
              id: c.item.id,
              title: c.item.title.slice(0, 150),
              value: c.value,
              date: c.item.target_date,
            })),
          };
        }
        const data: WidgetSnapshotV1 = {
          schema: 1,
          today,
          until: shiftDay(today, 8),
          from,
          to,
          monday,
          friendZone,
          dates,
          events,
          googleError: !!google.error,
          tasks: rows.map((t) => ({
            id: t.key,
            title: t.title.slice(0, 150),
            done: !!t.completed_at,
            due: t.due_date,
            priority: priorities[t.priority],
          })),
        };
        if (active) widgets?.publish(userId, JSON.stringify(data));
      } catch {
        if (active) widgets?.failed(userId);
      }
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    range,
    userId,
    preview,
    zone,
    today,
    days.items,
    days.failed,
    list.rows,
    list.loading,
    list.failed,
    tasks.pending,
    cal.failure,
    cal.categories.length,
    google.ready,
    google.error,
    monday,
    friendZone,
  ]);
  const p = useGlobalSearchParams(),
    path = usePathname(),
    router = useRouter(),
    handled = useRef("");
  const handleLink = useEffectEvent(() => {
    if (!p.widgetTap) {
      handled.current = "";
      return;
    }
    if (
      !p.widgetTap ||
      typeof p.widgetTap !== "string" ||
      handled.current === p.widgetTap ||
      preview
    )
      return;
    if (
      (path === "/dday" && !days.items) ||
      (path === "/task" && list.loading) ||
      (path === "/calendar" && !cal.categories.length)
    )
      return;
    handled.current = p.widgetTap;
    const finish = () =>
      router.setParams({ widgetTap: "", item: "", original: "", source: "" });
    if (typeof p.widgetOwner !== "string" || !widgets?.valid(p.widgetOwner)) {
      finish();
      return;
    }
    const tag = p.widgetOwner;
    const live = () => widgets?.valid(tag) && handled.current === p.widgetTap;
    if (path === "/dday") {
      const d = days.items?.find((x) => x.id === p.item);
      if (d) days.open(d);
    }
    if (path === "/task") {
      const row = list.rows?.find((x) => x.key === p.item);
      if (row) tasks.open({ kind: "detail", row });
    }
    if (path === "/calendar" && validDay(p.date) && p.item) {
      const date = p.date;
      void range(date, shiftDay(date, 1))
        .then((result) => {
          const event = result.find(
            (e) =>
              e.id === p.item &&
              e.originalDay === p.original &&
              e.sourceId === p.source,
          );
          if (live() && event) cal.open({ date, event });
        })
        .catch(() => {})
        .finally(() => {
          if (live()) finish();
        });
    } else finish();
  });
  useEffect(() => {
    handleLink();
  }, [
    path,
    p.widgetTap,
    p.item,
    p.date,
    p.original,
    p.source,
    days.items,
    list.loading,
    list.rows,
    cal.categories.length,
    range,
    preview,
  ]);
  return null;
}
