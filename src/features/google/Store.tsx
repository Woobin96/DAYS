import { useDaysToast } from "@/components/DaysToast";
import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { useNetworkState } from "expo-network";
import { usePathname } from "expo-router";
import {
  cached,
  connect,
  finish,
  googleRequest,
  loadState,
} from "@/services/google/client";
import {
  empty,
  dayTarget,
  occurrence,
  reason,
  type CacheEvent,
  type State,
} from "@/services/google/model";
import { useSession } from "../auth/Session";
import type { Occurrence } from "@/services/calendar/types";

type Command = Record<string, unknown>;
function useStore(uid: string, preview: boolean) {
  const toast = useDaysToast();
  const { drafts } = useSession();
  const [state, set] = useState<State>(empty),
    [busy, mark] = useState(false),
    [error, fail] = useState(""),
    [ready, init] = useState(preview);
  const [manual, fetchRange] = useState(0);
  const current = useRef(empty),
    pending = useRef(false),
    live = useRef(true),
    tail = useRef(Promise.resolve()),
    last = useRef(Number(drafts.get("gcLast") ?? 0));
  const path = usePathname(),
    { isConnected } = useNetworkState();
  const online = useRef<boolean | undefined>(undefined);
  const serial = useCallback(<T,>(job: () => Promise<T>) => {
    const next = tail.current.then(() => {
      if (!live.current) throw Error("session");
      return job();
    });
    tail.current = next.then(
      () => {},
      () => {},
    );
    return next;
  }, []);
  const reload = useCallback(async () => {
    const result = await loadState(uid);
    if (live.current) {
      current.current = result;
      set(result);
      init(true);
    }
    return result;
  }, [uid]);
  const [dayError, dayFail] = useState("");
  const [sendingDays, sendDays] = useState(false);
  // Use the same serialized channel as Calendar and OAuth. Re-read generations
  // inside the queue, since the local item can change during another request.
  const flushDays = useCallback(
    async (deletedId?: string) => {
      if (preview || !live.current) return;
      try {
        await serial(async () => {
          sendDays(true);
          dayFail("");
          const latest = await reload();
          if (!latest.connection) return;
          if (latest.daySetupError) throw Error("setup");
          let problem = "";
          for (const link of latest.dayLinks ?? []) {
            if (!live.current || !link.pending) continue;
            // A delete must use the tombstone's generation, even if the list is empty.
            if (deletedId && (link.dday_id !== deletedId || !link.removing))
              continue;
            const target = dayTarget(latest, link);
            if (!target) {
              problem = "target";
              continue;
            }
            try {
              const data = await googleRequest({
                action: "dday",
                connection: latest.connection.id,
                calendar: target.calendar_id,
                requestId: link.dday_id,
                generation: link.generation,
              });
              if (data.ok !== true || !data.id) throw Error("incomplete");
            } catch (e) {
              problem = reason(e);
              if (
                ["reauth", "network", "limit", "busy", "session"].includes(
                  problem,
                )
              )
                break;
            }
          }
          await reload();
          dayFail(problem);
        });
      } catch (e) {
        dayFail(reason(e));
      } finally {
        sendDays(false);
      }
    },
    [preview, serial, reload],
  );
  const run = useCallback(
    async (body: Command = { action: "sync" }) => {
      if (preview || !live.current || pending.current) return false;
      const automatic = !!body.automatic;
      if (automatic && Date.now() - last.current < 30000) return false;
      pending.current = true;
      if (!automatic) fail("");
      mark(true);
      let completed = false;
      try {
        await serial(async () => {
          const action = body.action;
          if (action === "connect" || action === "finish") {
            if (action === "connect") {
              // Session revalidation on browser return can remount this provider.
              const returning = connect(uid).then(async (ticket) => {
                if (!ticket) return false;
                drafts.set("lastCalendarReturn", ticket);
                await finish(uid, ticket);
                return true;
              });
              drafts.set("gcReturning", returning);
              try {
                if (!(await returning)) return;
              } finally {
                drafts.delete("gcReturning");
              }
            } else await finish(uid, String(body.ticket));
          } else if (action === "refresh") {
            await reload();
            return;
          } else {
            const conn = current.current.connection;
            if (!conn || (automatic && !conn.auto_sync)) return;
            if (action === "sync") {
              last.current = Date.now();
              drafts.set("gcLast", last.current);
              await googleRequest({ action: "list", connection: conn.id });
              const latest = await loadState(uid);
              let failure = "";
              for (const c of latest.calendars.filter((c) => c.selected)) {
                if (!live.current) break;
                try {
                  await googleRequest({
                    connection: conn.id,
                    action: "sync",
                    calendar: c.calendar_id,
                    automatic,
                  });
                } catch (e) {
                  failure = reason(e);
                  if (failure === "reauth") break;
                }
              }
              if (!automatic) fetchRange(Date.now());
              if (failure) throw Error(failure);
            } else {
              await googleRequest({ ...body, connection: conn.id });
              if (action === "settings") {
                fetchRange(0);
                if (body.selected === true)
                  await googleRequest({
                    action: "sync",
                    connection: conn.id,
                    calendar: body.calendar,
                  });
              }
            }
          }
          await reload();
          completed = true;
          fail("");
        });
        if (completed && !automatic && live.current) {
          switch (body.action) {
            case "sync":
              toast.success("캘린더가 동기화되었습니다.");
              break;
            case "settings":
              toast.success("설정이 변경되었습니다.");
              break;
            case "connect":
            case "finish":
              toast.success("Google Calendar가 연결되었습니다.");
              break;
            case "disconnect":
              toast.success("연결이 해제되었습니다.");
              break;
          }
        }
        if (
          ["sync", "settings", "finish", "connect"].includes(
            String(body.action),
          ) &&
          current.current.dayLinks?.some((link) => link.pending)
        )
          void flushDays();
        return true;
      } catch (e) {
        if (!automatic && live.current)
          toast.error("Google Calendar 연결과 권한을 확인해 주세요.");
        fail(reason(e));
        await reload().catch(() => init(true));
        return false;
      } finally {
        pending.current = false;
        mark(false);
      }
    },
    [uid, preview, serial, reload, drafts, flushDays, toast],
  );
  const auto = useCallback(() => {
    if (
      current.current.connection?.auto_sync &&
      !drafts.has("gcReturning") &&
      !(
        typeof window !== "undefined" &&
        window.location?.search?.includes("gc=")
      )
    )
      void run({ action: "sync", automatic: true });
  }, [run, drafts]);
  useEffect(() => {
    live.current = true;
    const returning = drafts.get("gcReturning") as Promise<boolean> | undefined;
    if (!preview && returning) {
      pending.current = true;
      mark(true);
      void returning
        .catch((e) => {
          if (live.current)
            toast.error("Google Calendar 연결과 권한을 확인해 주세요.");
          fail(reason(e));
          return false;
        })
        .then(async (connected) => {
          const result = await reload();
          if (connected && live.current && result.connection)
            toast.success("Google Calendar가 연결되었습니다.");
        })
        .catch(() => {
          init(true);
          fail("database");
        })
        .finally(() => {
          pending.current = false;
          mark(false);
        });
    } else if (!preview)
      void reload()
        .then(auto)
        .catch((e) => {
          if (live.current) {
            init(true);
            fail(reason(e));
          }
        });
    return () => {
      live.current = false;
    };
  }, [uid, preview, auto, reload, drafts, toast]);
  useEffect(() => {
    if (path === "/calendar") auto();
  }, [path, auto]);
  useEffect(() => {
    if (online.current === false && isConnected) {
      if (current.current.connection) auto();
      else if (!preview)
        void reload()
          .then(auto)
          .catch(() => {});
    }
    online.current = isConnected;
  }, [auto, isConnected, preview, reload]);
  const range = useMemo(() => {
    const queue = new Map<string, Promise<Occurrence[]>>();
    return (start: string, end: string) => {
      if (!state.connection || !state.calendars.some((c) => c.selected))
        return Promise.resolve([]);
      const key = start + "/" + end;
      if (queue.has(key)) return queue.get(key)!;
      const task = (async () => {
        let result: Occurrence[] = [];
        let cacheRead = false;
        try {
          result = await cached(uid, state, start, end);
          cacheRead = true;
          for (const c of state.calendars) {
            if (
              !c.selected ||
              !c.window_start ||
              !c.window_end ||
              (start >= c.window_start && end <= c.window_end)
            )
              continue;
            if (Date.now() - manual > 15000 && !state.connection?.auto_sync) {
              fail("outside");
              continue;
            }
            const { rows } = await serial(() =>
              googleRequest({
                action: "range",
                calendar: c.calendar_id,
                connection: state.connection!.id,
                start,
                end,
              }),
            );
            result = [
              ...result.filter((e) => e.sourceId !== c.calendar_id),
              ...(rows as CacheEvent[]).map((e) => occurrence(uid, c, e)),
            ];
          }
        } catch (e) {
          const code = reason(e);
          if (live.current && current.current === state) fail(code);
          queue.delete(key);
          // An unread cache is not an empty calendar. Let the outer range
          // evict this request and keep the last successful snapshot.
          if (
            !cacheRead ||
            ["session", "permission", "reauth", "revoke"].includes(code)
          )
            throw e;
        }
        // Render the existing D-Day card instead of a second editable mirror.
        const mirrors = new Set(
          state.dayLinks
            ?.filter((l) => l.event_id)
            .map((l) => JSON.stringify([l.calendar_id, l.event_id])),
        );
        return result.filter(
          (row) =>
            !mirrors.has(
              JSON.stringify([
                row.sourceId,
                row.google?.series ?? row.externalEventId,
              ]),
            ),
        );
      })();
      queue.set(key, task);
      if (queue.size > 16) queue.delete(queue.keys().next().value!);
      return task;
    };
  }, [state, manual, uid, serial]);
  async function event(body: Command) {
    const conn = state.connection;
    if (!conn || preview || pending.current) throw Error("busy");
    return serial(async () => {
      try {
        const data = await googleRequest({ ...body, connection: conn.id });
        if (body.action !== "detail") {
          await reload();
          fail("");
        }
        return data;
      } catch (e) {
        if (
          ["permission", "reauth", "missing", "reconcile"].includes(reason(e))
        ) {
          fail(reason(e));
          await reload().catch(() => {});
        }
        throw e;
      }
    });
  }
  return {
    state,
    flushDays,
    sendingDays,
    dayError,
    ready,
    busy,
    error:
      error ||
      state.connection?.problem ||
      state.calendars.find((c) => c.selected && c.problem)?.problem ||
      "",
    run,
    range,
    event,
  };
}
const Context = createContext<ReturnType<typeof useStore> | null>(null);
export function GoogleProvider({
  user,
  preview,
  children,
}: PropsWithChildren<{ user: string; preview: boolean }>) {
  const value = useStore(user, preview);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useGoogle() {
  const value = useContext(Context);
  if (!value) throw Error("GoogleProvider missing");
  return value;
}
