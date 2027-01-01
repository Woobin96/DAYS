import { useDaysToast } from "@/components/DaysToast";
import {
  createContext,
  useState,
  useMemo,
  useRef,
  useContext,
  useCallback,
  useEffect,
  type PropsWithChildren,
} from "react";
import { useRouter } from "expo-router";
import { useNetworkState } from "expo-network";
import { AppState } from "react-native";
import { validDay } from "@/utils/dates";
import {
  RoutineError,
  readRoutines,
  writeRoutine,
  type Action,
} from "@/services/routine/api";
import {
  stats,
  record,
  celebration,
  summary,
  widgetData,
  type Indexed,
} from "@/services/routine/model";
import { useCalendar } from "../calendar/Store";
import { useTogether } from "../together/Store";
import { useSettings } from "../account/Settings";
import { useFriends } from "../friends/Store";
import { widgets } from "../widgets/bridge";

function useStore() {
  const toast = useDaysToast();
  const { user, today, now, pair, signal } = useTogether(),
    pairId = pair?.id;
  const { preview } = useCalendar(),
    { isConnected } = useNetworkState(),
    router = useRouter();
  const { react } = useFriends(),
    { pulse } = useSettings();
  const [data, set] = useState<Indexed[]>(),
    [error, fail] = useState(""),
    [busy, lock] = useState(false);
  const [active, setActive] = useState(false),
    [focus, select] = useState<{ id?: string; day?: string; shared?: boolean }>(
      {},
    );
  const [milestone, show] = useState("");
  const seq = useRef(0),
    writing = useRef(false),
    live = useRef(true);
  const previous = useRef<{ today: string; items: Indexed[] } | null>(null);
  const list = useMemo(
    () => data?.filter((x) => !x.pair_id || x.pair_id === pairId) ?? [],
    [data, pairId],
  );
  const refresh = useCallback(async () => {
    if (preview || !live.current) return;
    const n = ++seq.current;
    try {
      const fresh = await readRoutines(user);
      if (n !== seq.current || !live.current) return;
      const prior = previous.current;
      previous.current = { today, items: fresh };
      if (prior?.today === today) {
        const old = new Map(prior.items.map((r) => [r.id, r]));
        const newlyDone = summary(fresh, today).rows.find((row) => {
          const before = old.get(row.r.id);
          return row.done && before && !record(before, today)?.done;
        });
        if (newlyDone) {
          const visible = summary(
            fresh.filter((x) => !x.archived_on && !x.periods[0].paused),
            today,
          );
          show(
            celebration(
              stats(newlyDone.r, today).current,
              !prior.items.some((x) => stats(x, today).total),
              visible.total > 0 && visible.done === visible.total,
            ),
          );
          react("COMPLETE");
        }
      }
      set(fresh);
      fail("");
      widgets?.routine?.(user, JSON.stringify(widgetData(fresh, today)));
      return fresh;
    } catch (e) {
      if (n === seq.current && live.current) {
        previous.current = null;
        set(undefined);
        fail(
          e instanceof RoutineError ? e.message : "루틴을 불러오지 못했어요.",
        );
      }
    }
  }, [user, preview, today, react]);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  useEffect(() => {
    if (AppState.currentState === "background" || writing.current) return;
    const timer = setTimeout(() => {
      if (!writing.current) void refresh();
    }, 60);
    return () => clearTimeout(timer);
  }, [signal, pairId, refresh, now, isConnected]);
  useEffect(() => {
    if (milestone) {
      const timer = setTimeout(() => show(""), 3000);
      return () => clearTimeout(timer);
    }
  }, [milestone]);
  async function save(action: Action, r?: Indexed, values: object = {}) {
    if (writing.current || preview || !live.current) return false;
    if (isConnected === false) {
      toast.warning("네트워크 연결 후 다시 시도해 주세요.");
      fail("오프라인이에요. 연결 후 다시 시도해 주세요.");
      return false;
    }
    writing.current = true;
    lock(true);
    fail("");
    show("");
    try {
      await writeRoutine(user, action, {
        ...values,
        ...(r && { id: r.id, revision: r.revision, pair_id: r.pair_id }),
      });
      await refresh();
      if (!live.current) return false;
      pulse();
      if (action !== "mark")
        toast.success(
          action === "create"
            ? "루틴이 등록되었습니다."
            : action === "delete"
              ? "루틴이 삭제되었습니다."
              : action === "subscribe"
                ? "알림 설정이 저장되었습니다."
                : "루틴이 수정되었습니다.",
        );
      return true;
    } catch (e) {
      toast.error("루틴 변경을 저장하지 못했습니다.");
      await refresh();
      if (live.current)
        fail(
          e instanceof RoutineError ? e.message : "저장 상태를 확인해 주세요.",
        );
      return false;
    } finally {
      writing.current = false;
      if (live.current) lock(false);
    }
  }
  const open = useCallback(
    (id?: string, day?: string, shared = false) => {
      select({ id, day: validDay(day) ? day : undefined, shared });
      setActive(true);
      router.navigate("/task");
    },
    [router],
  );
  return {
    list,
    user,
    pairId,
    ready: !!data,
    today,
    preview,
    error,
    busy,
    refresh,
    save,
    milestone,
    active,
    setActive,
    focus: focus.shared && !pairId ? {} : focus,
    select,
    open,
  };
}
const Context = createContext<ReturnType<typeof useStore> | null>(null);
export function RoutineProvider({ children }: PropsWithChildren) {
  const store = useStore();
  return <Context.Provider value={store}>{children}</Context.Provider>;
}
export function useRoutine() {
  return useContext(Context)!;
}
