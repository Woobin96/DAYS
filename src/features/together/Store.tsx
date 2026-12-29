import { dates, togetherEvents } from "@/services/together/model";
import { fields } from "@/services/calendar/dates";
import { localClock, shiftDay } from "@/utils/dates";
import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "@/services/auth/client";
import { call } from "@/services/together/api";
import type { Pair } from "@/services/together/model";
import { widgets } from "../widgets/bridge";
import { useNetworkState } from "expo-network";
import { useRouter } from "expo-router";
import { pending } from "@/services/together/invite";

function usePair(user: string, preview: boolean) {
  const [signal, notify] = useState(0);
  const [pair, set] = useState<Pair | null>(null),
    [ready, mark] = useState(false),
    [error, fail] = useState(false);
  const [our, mode] = useState(false),
    [now, tick] = useState(() => Date.now());
  const today = localClock(new Date(now), "Asia/Seoul").date;
  const { isConnected } = useNetworkState();
  const seq = useRef(0),
    alive = useRef(true);
  const key = "days.our." + user;
  const router = useRouter();
  const refresh = useCallback(async () => {
    if (preview || !alive.current) return;
    const order = ++seq.current;
    try {
      const next = await call<Pair | null>(user, "read", {});
      if (!alive.current || order !== seq.current) return;
      if (next && widgets?.together) {
        const day = localClock(new Date(), "Asia/Seoul").date,
          end = shiftDay(day, 367);
        const events = togetherEvents(
          next,
          day,
          shiftDay(day, 90),
          "Asia/Seoul",
        )
          .filter((e) => e.allDay || Date.parse(e.endsAt) > Date.now())
          .slice(0, 6)
          .map((e) => ({
            day: fields(e, "Asia/Seoul").start,
            title: e.title.slice(0, 48),
          }));
        widgets.together(
          user,
          JSON.stringify({
            since: next.since,
            events,
            dates: dates(next, day, end)
              .slice(0, 6)
              .map((e) => ({ day: e.day, title: e.title.slice(0, 48) })),
            friends: next.people.map((p) => p.friend),
          }),
        );
      }
      set((prev) =>
        JSON.stringify(prev) === JSON.stringify(next) ? prev : next,
      );
      if (!next) {
        mode(false);
        widgets?.together?.(user, "");
        void AsyncStorage.removeItem(key).catch(() => {});
      }
      fail(false);
      mark(true);
    } catch {
      if (order === seq.current && alive.current) {
        set(null);
        fail(true);
        mark(true);
        widgets?.together?.(user, "");
      }
    }
  }, [user, preview, key]);
  useEffect(() => {
    if (preview) return;
    alive.current = true;
    void pending()
      .then((code) => {
        if (code && alive.current) router.replace("/my");
      })
      .catch(() => {});
    const db = supabase();
    const channel = db
      .channel("together-" + user)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "together_signal",
          filter: "user_id=eq." + user,
        },
        () => {
          notify((v) => v + 1);
          void refresh();
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void refresh();
      });
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        tick(Date.now());
        void refresh();
      }
    });
    const timer = setInterval(() => {
      tick(Date.now());
      if (AppState.currentState === "active") void refresh();
    }, 45000);
    return () => {
      alive.current = false;

      clearInterval(timer);
      sub.remove();
      void db.removeChannel(channel);
    };
  }, [preview, user, refresh, router]);
  useEffect(() => {
    if (!preview) {
      const task = setTimeout(() => void refresh(), 0);
      return () => clearTimeout(task);
    }
  }, [isConnected, refresh, preview]);
  const id = pair?.id;
  useEffect(() => {
    if (!id) return;
    let live = true;
    void AsyncStorage.getItem(key)
      .then((v) => {
        if (live) mode(v === id);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [id, key]);
  function switchMode(value: boolean) {
    mode(value);
    void AsyncStorage.setItem(key, value && id ? id : "").catch(() => {});
  }
  async function run<T = void>(action: string, p: object = {}) {
    if (preview || !alive.current) throw Error("로그인이 필요합니다.");
    if (action === "disconnect") {
      widgets?.together?.(user, "");
      mode(false);
      void AsyncStorage.removeItem(key).catch(() => {});
    }
    try {
      return await call<T>(user, action, { ...p, couple: id });
    } finally {
      if (action !== "review" && action !== "issue") await refresh();
    }
  }
  return {
    pair,
    signal,
    ready,
    error,
    refresh,
    our: !!pair && our,
    switchMode,
    run,
    user,
    today,
    now,
  };
}
const Context = createContext<ReturnType<typeof usePair> | null>(null);
export function TogetherProvider({
  children,
  user,
  preview,
}: PropsWithChildren<{ user: string; preview: boolean }>) {
  const store = usePair(user, preview);
  return <Context.Provider value={store}>{children}</Context.Provider>;
}
export function useTogether() {
  const value = useContext(Context);
  if (!value) throw Error("TogetherProvider missing");
  return value;
}
