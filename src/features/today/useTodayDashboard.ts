import { useDays } from "../dday/Store";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSession } from "../auth/Session";
import { useCalendar } from "../calendar/Store";
import { localClock, weekOf } from "@/utils/dates";
import brand from "@/constants/brand.json";
import { dashboardReader } from "@/services/dashboard";
import type { Task } from "@/types/domain";

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setTimeout>;
      function update() {
        clearTimeout(timer);
        setNow(new Date());
        timer = setTimeout(update, 60000 - (Date.now() % 60000));
      }
      update();
      const sub = AppState.addEventListener("change", (value) => {
        if (value === "active") update();
      });
      return () => {
        clearTimeout(timer);
        sub.remove();
      };
    }, []),
  );
  return now;
}

type Snapshot<T> = { key: string; data?: T; error?: boolean; loading: boolean };
function useSection<T>(
  key: string,
  read: (day: string) => Promise<T>,
  pending = false,
) {
  const [snapshot, set] = useState<Snapshot<T>>({ key, loading: true });
  const [revision, retry] = useState(0);
  useEffect(() => {
    let active = true;
    set((previous) => ({
      key,
      loading: true,
      data: previous.key === key ? previous.data : undefined,
    }));
    if (pending) return;
    read(key)
      .then((data) => {
        if (active) set({ key, data, loading: false });
      })
      .catch(() => {
        if (active)
          set((previous) => ({ ...previous, loading: false, error: true }));
      });
    return () => {
      active = false;
    };
  }, [key, read, revision, pending]);
  const current = snapshot.key === key ? snapshot : { key, loading: true };
  return { ...current, retry: () => retry((n) => n + 1) };
}
export function useTodayDashboard() {
  const { preview } = useSession();
  const days = useDays();
  const { userId, range, categories, failure, retry, invalidate } =
    useCalendar();
  const now = useClock();
  const zone = brand.zone;
  const { date: today, hour } = localClock(now, zone);
  const [picked, pick] = useState<string | null>(null);
  const selected = picked ?? today;
  const week = useMemo(() => weekOf(selected), [selected]);
  const fixtureDay = __DEV__ && preview ? today : null;
  const fixtures = useMemo(() => {
    if (__DEV__ && fixtureDay) {
      const { previewRecords } =
        require("./preview") as typeof import("./preview");
      const { tasks } = previewRecords(fixtureDay, zone);
      return { tasks, events: [], sources: [] };
    }
  }, [fixtureDay, zone]);
  const reader = useMemo(
    () =>
      dashboardReader(
        userId,
        zone,
        {
          ...(fixtures ?? { tasks: [], events: [], sources: [] }),
          ddays: days.items ?? [],
        },
        range,
        !preview,
      ),
    [userId, zone, fixtures, range, days.items, preview],
  );
  const pending = !categories.length && !failure;
  const events = useSection(week[0], reader.week, pending);
  const tasks = useSection(selected, reader.tasks);
  const [checked, change] = useState<Record<string, boolean>>({});
  const previewTasks =
    fixtureDay && tasks.data
      ? tasks.data.map((task) => ({
          ...task,
          completed: checked[task.id] ?? task.completed,
        }))
      : tasks.data;
  const toggleTask = fixtureDay
    ? (task: Task) =>
        change((previous) => ({
          ...previous,
          [task.id]: !(previous[task.id] ?? task.completed),
        }))
    : undefined;
  const featured = {
    data: days.items ? days.hero : undefined,
    error: days.failed,
    loading: !days.items && !days.failed,
    retry: days.load,
  };
  const upcoming = useSection(today, reader.upcoming, pending);
  const sections = [events, tasks, featured, upcoming];
  const refreshing = sections.some((section) => section.loading);
  return {
    now,
    today,
    hour,
    zone,
    selected,
    week,
    pick,
    events: failure ? { ...events, retry } : events,
    tasks: { ...tasks, data: previewTasks },
    toggleTask,
    featured,
    upcoming: failure ? { ...upcoming, retry } : upcoming,
    refreshing,
    refresh: reader.connected
      ? () => {
          if (!refreshing) {
            (failure ? retry : invalidate)();
            void days.load();
          }
        }
      : undefined,
  };
}
