import { TogetherProvider, useTogether } from "../together/Store";
import { GoogleProvider, useGoogle } from "../google/Store";
import { merge } from "@/services/google/model";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import { Toast } from "@/components";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppState, View } from "react-native";
import { useSession } from "../auth/Session";
import { localClock, shiftDay } from "@/utils/dates";
import {
  remoteRepository,
  previewRepository,
} from "@/services/calendar/repository";
import { eventDays } from "@/services/dashboard";
import { expand } from "@/services/calendar/expand";
import type { Occurrence, CalendarRepository } from "@/services/calendar/types";
import type { EventCategory } from "@/types/domain";
import brand from "@/constants/brand.json";
import { EventDialog } from "./EventDialog";

export type Selection = {
  date: string;
  hour?: number;
  zone?: string;
  couple?: string;
  event?: Occurrence;
};
function useStore(userId: string, preview: boolean) {
  const zone = brand.zone;
  const {
    range: googleRange,
    state: { links },
  } = useGoogle();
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
  const { drafts } = useSession();
  const [dialog, select] = useState<Selection | undefined>(
    () => drafts.get("calendarDialog") as Selection | undefined,
  );
  function open(value?: Selection) {
    if (!value) {
      drafts.delete("calendarDialog");
      drafts.delete("calendarForm");
    } else drafts.set("calendarDialog", value);
    select(value);
  }
  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [failure, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (active) {
        active = false;
        fail(true);
      }
    }, 20000);
    repository
      .categories()
      .then((rows) => {
        if (active) {
          if (!rows?.length) throw Error("categories");
          setCategories(rows);
          fail(false);
        }
      })
      .catch(() => {
        if (active) fail(true);
      })
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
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
    return (from: string, to: string, viewZone: string = zone) => {
      if (!categories.length) return Promise.reject(Error("categories"));
      const key = viewZone + "/" + from + "/" + to;
      const hit = cache.get(key);
      if (hit) return hit;
      const job = Promise.all([
        repository.range(from, to, viewZone),
        viewZone === zone
          ? googleRange(from, to)
          : googleRange(shiftDay(from, -1), shiftDay(to, 1)),
      ]).then(([items, remote]) =>
        merge(
          expand(items, categories, from, to, viewZone),
          viewZone === zone
            ? remote
            : remote.filter((row) => {
                const span = row && eventDays(row, viewZone);
                return span && span.first < to && span.last >= from;
              }),
          links,
        ),
      );
      cache.set(key, job);
      job.catch(() => cache.delete(key));
      if (cache.size > 16) cache.delete(cache.keys().next().value!);
      return job;
    };
  }, [repository, revision, categories, zone, googleRange, links]);
  const [feedback, notify] = useState("");
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => notify(""), 2400);
    return () => clearTimeout(timer);
  }, [feedback]);
  const write: CalendarRepository["write"] = async (change) => {
    await repository.write(change);
    notify(change.value ? "일정을 저장했어요." : "일정을 삭제했어요.");
    invalidate();
    open(undefined);
  };
  return {
    range,
    feedback,
    dismiss: () => notify(""),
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
  const safe = useSafeAreaInsets();
  const { pair, ready } = useTogether();
  const { drafts } = useSession();
  const shared =
    store.dialog?.event?.shared?.pair ??
    store.dialog?.couple ??
    (drafts.get("calendarForm") as { sharedPair?: string } | undefined)
      ?.sharedPair;
  const visible = !shared || shared === pair?.id;
  useEffect(() => {
    if (ready && !visible) store.open(undefined);
  }, [ready, visible, store]);
  return (
    <Store.Provider value={store}>
      {children}
      {!!store.feedback && !store.dialog && (
        <View
          style={{
            position: "absolute",
            top: safe.top + 8,
            left: safe.left + 16,
            right: safe.right + 16,
            alignItems: "center",
          }}
        >
          <View style={{ width: "100%", maxWidth: 480 }}>
            <Toast
              kind="success"
              message={store.feedback}
              onDismiss={store.dismiss}
            />
          </View>
        </View>
      )}
      {visible && store.dialog && <EventDialog selection={store.dialog} />}
    </Store.Provider>
  );
}
export function CalendarProvider({ children }: PropsWithChildren) {
  const { state, preview } = useSession();
  const id = state.account?.id ?? (__DEV__ && preview ? "preview" : null);
  return id ? (
    <GoogleProvider key={id} user={id} preview={preview}>
      <TogetherProvider user={id} preview={preview}>
        <Scope userId={id} preview={preview}>
          {children}
        </Scope>
      </TogetherProvider>
    </GoogleProvider>
  ) : null;
}
