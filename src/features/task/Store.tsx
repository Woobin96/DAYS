import { useDaysToast } from "@/components/DaysToast";
import { useTabInset } from "@/navigation/TabLayout";
import { useFriends } from "../friends/Store";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState, View, Pressable } from "react-native";
import { randomUUID } from "expo-crypto";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppText, Row } from "@/components";
import { useTheme } from "@/theme";
import { useCalendar } from "../calendar/Store";
import { useSession } from "../auth/Session";
import { localClock, shiftDay } from "@/utils/dates";
import { taskRepository, pageSize } from "@/services/task/repository";
import { applyChange, change, expandTasks } from "@/services/task/logic";
import {
  sorts,
  type Master,
  type Query,
  type TaskList,
  type TaskRow,
  type Write,
} from "@/services/task/model";
import { TaskDialog } from "./Dialog";
import { ListDialog } from "./Lists";

export type Panel =
  | { kind: "new"; id: string; date: string | null; list?: string }
  | { kind: "detail" | "edit" | "complete"; row: TaskRow }
  | { kind: "lists" };
type Notice = { text: string; undo?: Write; retry?: () => void };
function useStore() {
  const toast = useDaysToast();
  const { react, collection, offline, active } = useFriends();
  const { userId, preview, zone } = useCalendar();
  const { drafts } = useSession();
  const repo = useMemo(
    () => taskRepository(userId, preview, zone),
    [userId, preview, zone],
  );
  const [now, tick] = useState(() => new Date());
  const today = localClock(now, zone).date;
  const [panel, select] = useState<Panel | undefined>(
    () => drafts.get("taskPanel") as Panel | undefined,
  );
  const [lists, setLists] = useState<TaskList[]>([]);
  const [listError, setListError] = useState(false);
  const [notice, tell] = useState<Notice>();
  const [pending, setPending] = useState<Write>();
  const changes = useRef(new Set<(w: Write) => void>()).current;
  const lock = useRef(false);
  const [version, bump] = useState(0);
  const [pivot, jump] = useState<string>();
  const [sort, sortBy] = useState(sorts[0]);
  const [completed, show] = useState(false);
  const pref = "days.tasks." + userId;
  const touched = useRef(false);
  function preferences(order: string, done: boolean) {
    touched.current = true;
    sortBy(order);
    show(done);
    void AsyncStorage.setItem(pref, JSON.stringify([order, done])).then(
      () => toast.success("설정이 변경되었습니다."),
      () => toast.error("할 일 표시 설정을 저장하지 못했습니다."),
    );
  }
  const refresh = useCallback(() => bump((n) => n + 1), []);
  const listTicket = useRef(0);
  const loadLists = useCallback(async () => {
    const id = ++listTicket.current;
    try {
      const data = await repo.readLists();
      if (listTicket.current === id) {
        setLists(data);
        setListError(false);
      }
    } catch {
      if (listTicket.current === id) setListError(true);
    }
  }, [repo]);
  useEffect(() => {
    void AsyncStorage.getItem(pref)
      .then((s) => {
        if (!s || touched.current) return;
        const [order, done] = JSON.parse(s);
        if (sorts.includes(order)) sortBy(order);
        show(done === true);
      })
      .catch(() => {});
    void loadLists();
    let handle: ReturnType<typeof setTimeout>;
    const clock = () => {
      clearTimeout(handle);
      tick(new Date());
      handle = setTimeout(clock, 60020 - (Date.now() % 60000));
    };
    clock();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        clock();
        refresh();
        void loadLists();
      }
    });
    return () => {
      clearTimeout(handle);
      sub.remove();
      listTicket.current++;
    };
  }, [repo, pref, loadLists, refresh]);
  useEffect(() => {
    if (!notice || notice.retry) return;
    const timer = setTimeout(() => tell(undefined), 6500);
    return () => clearTimeout(timer);
  }, [notice]);
  const page = useMemo(() => {
    const cache = new Map<string, Promise<Master[]>>();
    return (q: Query, after: string | null) => {
      const key = JSON.stringify([q, after]);
      const hit = cache.get(key);
      if (hit) return hit;
      const job = repo.page(q, after);
      cache.set(key, job);
      job.catch(() => cache.delete(key));
      if (cache.size > 24) cache.delete(cache.keys().next().value!);
      return job;
    };
  }, [repo, version]);
  function open(p?: Panel) {
    drafts.delete("taskForm");
    if (p?.kind === "edit" || p?.kind === "new") drafts.set("taskPanel", p);
    else drafts.delete("taskPanel");
    select(p);
    tell(undefined);
  }
  function create(date: string | null = null, list?: string) {
    open({ kind: "new", id: randomUUID(), date, list });
  }
  // Same-session retries only. Task contents never enter unencrypted device storage.
  const queueKey = "pendingCompletion." + userId;
  const [queue, updateQueue] = useState<Write[]>(
    () => (drafts.get(queueKey) as Write[]) ?? [],
  );
  function replaceQueue(items: Write[]) {
    drafts.set(queueKey, items);
    updateQueue(items);
  }
  const [attempt, retryQueue] = useState(0);
  const replay = useEffectEvent(async () => {
    const first = queue[0];
    if (!first || lock.current || offline || !active) return;
    try {
      await write(first, true);
      // Distinct occurrences share their series revision. Only advance it
      // after our own successful write, never after a stale response.
      replaceQueue(
        queue
          .slice(1)
          .map((item) =>
            first.day &&
            item.day &&
            item.id === first.id &&
            item.revision === first.revision
              ? { ...item, revision: item.revision + 1 }
              : item,
          ),
      );
      retryQueue(0);
      tell({ text: "대기 중인 완료를 반영했어요." });
    } catch (e) {
      if (e instanceof Error && e.message === "network") {
        retryQueue((n) => n + 1);
        return;
      }
      replaceQueue(queue.slice(1));
      retryQueue(0);
      refresh();
      collection.refresh();
      tell({
        text: "대기한 할 일이 변경됐거나 저장되지 않았어요. 최신 상태를 확인해 주세요.",
        retry: refresh,
      });
    }
  });
  useEffect(() => {
    if (!queue.length || pending || offline || !active || preview) return;
    const timer = setTimeout(
      () => void replay(),
      Math.min(30000, 600 * 2 ** Math.min(attempt, 6)),
    );
    return () => clearTimeout(timer);
  }, [queue, pending, offline, active, attempt, preview]);
  async function write(w: Write, retry = false) {
    if (lock.current) throw Error("busy");
    lock.current = true;
    setPending(w);
    tell(undefined);
    try {
      await repo.write(w, retry);
      if (w.data?.completed_at) collection.refresh();
      changes.forEach((callback) => callback(w));
      refresh();
      if (w.op === "save" && w.data?.recurrence_rule && w.data.due_date) {
        const anchor = pivot ?? today;
        if (
          w.data.due_date >= shiftDay(anchor, 61) ||
          (w.data.recurrence_rule.until &&
            w.data.recurrence_rule.until < shiftDay(anchor, -30))
        )
          jump(w.data.due_date);
      }
    } finally {
      lock.current = false;
      setPending(undefined);
    }
  }
  async function toggle(row: TaskRow, all?: boolean) {
    if (lock.current) return;
    if (queue.some((w) => w.id === row.master.id && w.day === row.day)) {
      tell({ text: "이미 완료 확인을 기다리는 할 일이에요." });
      return;
    }
    if (
      !row.completed_at &&
      all === undefined &&
      row.subitems.some((s) => !s.done)
    ) {
      open({ kind: "complete", row });
      return;
    }
    const data = {
      ...row,
      completed_at: row.completed_at ? null : new Date().toISOString(),
      subitems: all
        ? row.subitems.map((s) => ({ ...s, done: true }))
        : row.subitems,
    };
    const w = change(row, data);
    try {
      await write(w);
      if (data.completed_at)
        react("HAPPY", row.key + ":" + w.revision, row.due_date ?? undefined);
      else react();
      if (panel) open();
      tell({
        text: data.completed_at ? "할 일을 완료했어요." : "완료를 취소했어요.",
        undo: { ...change(row, row), revision: w.revision + 1 },
      });
    } catch (e) {
      if (
        !preview &&
        data.completed_at &&
        e instanceof Error &&
        e.message === "network"
      ) {
        if (!queue.some((x) => x.id === w.id && x.day === w.day))
          replaceQueue([...queue, w]);
        if (panel) open();
        tell({ text: "완료 확인 대기 중 · 연결이 복구되면 다시 시도해요." });
        return;
      }
      react("ERROR");
      throw Error("toggle");
    }
  }
  function check(row: TaskRow) {
    void toggle(row).catch(() =>
      tell({ text: "완료 상태를 저장하지 못했어요.", retry: () => check(row) }),
    );
  }
  async function undo(w: Write) {
    try {
      await write(w);
      react();
      tell({ text: "이전 상태로 되돌렸어요." });
    } catch {
      tell({
        text: "되돌리지 못했어요. 최신 상태를 확인해 주세요.",
        retry: refresh,
      });
    }
  }
  return {
    changes,
    userId,
    zone,
    now,
    today,
    page,
    lists,
    loadLists,
    listError,
    refresh,
    repo,
    pending,
    waiting: queue.length > 0,
    panel,
    open,
    create,
    toggle,
    check,
    write,
    notice,
    tell,
    undo,
    sort,
    completed,
    preferences,
    pivot,
    jump,
  };
}
const Context = createContext<ReturnType<typeof useStore> | null>(null);
export function useTasks() {
  const value = useContext(Context);
  if (!value) throw Error("TaskProvider missing");
  return value;
}
export function useTaskRange(
  from: string,
  to: string,
  scope: Query["scope"],
  search = "",
) {
  const { page, pending, refresh, changes } = useTasks();
  const key = from + "/" + to + "/" + scope + "/" + search;
  const [limit, increase] = useState({ key, count: 1 });
  const pages = key === limit.key ? limit.count : 1;
  const [snapshot, set] = useState<{
    key: string;
    items?: Master[];
    loading: boolean;
    error?: boolean;
    more?: boolean;
  }>({ key, loading: true });
  useEffect(() => {
    let active = true;
    const q = { from, to, scope, search };
    set((old) =>
      old.key === key
        ? { ...old, loading: true, error: false }
        : { key, loading: true },
    );
    async function read() {
      let after: string | null = null;
      const items: Master[] = [];
      for (let n = 1; active; n++) {
        const next: Master[] = await page(q, after);
        if (!active) return;
        items.push(...next);
        if (next.length < pageSize || (scope === "all" && n >= pages)) {
          set({ key, items, loading: false, more: next.length === pageSize });
          break;
        }
        after = next[next.length - 1].id;
      }
    }
    void read().catch(() => {
      if (active) set((old) => ({ ...old, error: true, loading: false }));
    });
    return () => {
      active = false;
    };
  }, [page, key, pages, scope, from, to, search]);
  useEffect(() => {
    const apply = (w: Write) =>
      set((old) => ({
        ...old,
        items: old.items?.flatMap((m) => {
          if (m.id !== w.id || m.revision !== w.revision) return [m];
          const next = applyChange(m, w);
          return next ? [next] : [];
        }),
      }));
    changes.add(apply);
    return () => {
      changes.delete(apply);
    };
  }, [changes]);
  const current = snapshot.key === key ? snapshot : undefined;
  const rows = useMemo(
    () =>
      current?.items?.flatMap((m) => {
        const value =
          pending?.id === m.id &&
          pending.revision === m.revision &&
          pending.op !== "delete"
            ? applyChange(m, pending)
            : m;
        return value ? expandTasks(value, { from, to, scope }) : [];
      }),
    [current?.items, pending, from, to, scope],
  );
  return {
    rows,
    loading: current?.loading ?? true,
    failed: !!current?.error,
    retry: refresh,
    more: current?.more ? () => increase({ key, count: pages + 1 }) : undefined,
  };
}
export function useTodayTasks(date: string) {
  const { today } = useTasks();
  const real = date === today;
  return useTaskRange(
    real ? shiftDay(date, -30) : date,
    shiftDay(date, 1),
    real ? "today" : "date",
  );
}
function Feedback() {
  const inset = useTabInset();
  const { notice, undo, tell } = useTasks();
  const { colors } = useTheme();
  if (!notice) return null;
  return (
    <View
      style={{
        position: "absolute",
        left: 12,
        right: 12,
        bottom: inset + 16,
        maxWidth: 560,
        alignSelf: "center",
        marginHorizontal: "auto",
        backgroundColor: colors.text,
        borderRadius: 16,
        paddingHorizontal: 16,
      }}
    >
      <Row style={{ minHeight: 52 }}>
        <AppText
          accessibilityLiveRegion="polite"
          style={{ color: colors.background, flex: 1 }}
        >
          {notice.text}
        </AppText>
        <Pressable
          accessibilityRole="button"
          style={{ minHeight: 48, justifyContent: "center" }}
          onPress={() => {
            tell(undefined);
            if (notice.undo) void undo(notice.undo);
            else notice.retry?.();
          }}
        >
          <AppText variant="large" style={{ color: colors.background }}>
            {notice.undo ? "실행 취소" : notice.retry ? "다시 시도" : "닫기"}
          </AppText>
        </Pressable>
      </Row>
    </View>
  );
}
export function TaskProvider({ children }: PropsWithChildren) {
  const store = useStore();
  return (
    <Context.Provider value={store}>
      {children}
      <Feedback />
      {store.panel?.kind === "lists" ? (
        <ListDialog />
      ) : store.panel ? (
        <TaskDialog
          key={
            store.panel.kind === "new"
              ? store.panel.id
              : store.panel.row.key + store.panel.kind
          }
          panel={store.panel}
        />
      ) : null}
    </Context.Provider>
  );
}
