import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState } from "react-native";
import { useSession } from "../auth/Session";
import { localClock } from "@/utils/dates";
import {
  remoteRepository,
  previewRepository,
} from "@/services/calendar/repository";
import { expand } from "@/services/calendar/expand";
import type { Occurrence, CalendarRepository } from "@/services/calendar/types";
import type { EventCategory } from "@/types/domain";
import brand from "@/constants/brand.json";
import { EventDialog } from "./EventDialog";

export type Selection = { date: string; hour?: number; event?: Occurrence };
function useStore(userId: string, preview: boolean) {
  const zone = brand.zone;
  const repository = useMemo(() => {
    if (__DEV__ && preview) {
      const { previewRecords } =
        require("../today/preview") as typeof import("../today/preview");
      return previewRepository(
        previewRecords(localClock(new Date(), zone).date, zone).events,
      );
    }
    return remoteRepository(userId);
  }, [preview, userId, zone]);
  const [revision, bump] = useState(0);
  const [dialog, open] = useState<Selection>();
  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [failure, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    repository
      .categories()
      .then((rows) => {
        if (active) {
          setCategories(rows);
          fail(false);
        }
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [repository, attempt]);
  const invalidate = useCallback(() => bump((n) => n + 1), []);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (s) => {
      if (s === "active") invalidate();
    });
    return () => subscription.remove();
  }, [invalidate]);
  const category: CalendarRepository["category"] = async (item, action) => {
    await repository.category(item, action);
    setCategories((list) =>
      action === "create"
        ? [...list, item]
        : action === "color"
          ? list.map((c) => (c.id === item.id ? item : c))
          : list.filter((c) => c.id !== item.id),
    );
  };
  const range = useMemo(() => {
    const cache = new Map<string, Promise<Occurrence[]>>();
    return (from: string, to: string) => {
      if (!categories.length) return Promise.reject(Error("categories"));
      const key = from + "/" + to;
      const hit = cache.get(key);
      if (hit) return hit;
      const job = repository
        .range(from, to, zone)
        .then((items) => expand(items, categories, from, to, zone));
      cache.set(key, job);
      job.catch(() => cache.delete(key));
      if (cache.size > 16) cache.delete(cache.keys().next().value!);
      return job;
    };
  }, [repository, revision, categories, zone]);
  const write: CalendarRepository["write"] = async (change) => {
    await repository.write(change);
    invalidate();
    open(undefined);
  };
  return {
    range,
    category,
    categories,
    write,
    dialog,
    open,
    userId,
    preview,
    zone,
    invalidate,
    failure,
    retry: () => retry((n) => n + 1),
  };
}
const Store = createContext<ReturnType<typeof useStore> | null>(null);
export function useCalendar() {
  const value = useContext(Store);
  if (!value) throw Error("CalendarProvider missing");
  return value;
}
function Scope({
  children,
  userId,
  preview,
}: PropsWithChildren<{ userId: string; preview: boolean }>) {
  const store = useStore(userId, preview);
  return (
    <Store.Provider value={store}>
      {children}
      {store.dialog && <EventDialog selection={store.dialog} />}
    </Store.Provider>
  );
}
export function CalendarProvider({ children }: PropsWithChildren) {
  const { state, preview } = useSession();
  const id = state.account?.id ?? (__DEV__ && preview ? "preview" : null);
  return id ? (
    <Scope key={id} userId={id} preview={preview}>
      {children}
    </Scope>
  ) : null;
}
