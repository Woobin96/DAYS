import { useDaysToast } from "@/components/DaysToast";
import { useDayDraft } from "./draft";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { randomUUID } from "expo-crypto";
import { Image } from "expo-image";
import { useGoogle } from "../google/Store";
import { useCalendar } from "../calendar/Store";
import { localClock } from "@/utils/dates";
import { dayRepository } from "@/services/dday/repository";
import {
  initialDay,
  views,
  orders,
  type Layout,
  type DayItem,
} from "@/services/dday/model";
import { calculate, featured } from "@/services/dday/calculate";
import { swatches } from "@/theme/tokens";
import { DayDialog } from "./Dialog";

function useDayStore(user: string, preview: boolean, zone: string) {
  const toast = useDaysToast();
  const { flushDays } = useGoogle();
  const repo = useMemo(() => dayRepository(user, preview), [user, preview]);
  const [items, set] = useState<DayItem[]>();
  const [failed, fail] = useState(false);
  const { current, drafts } = useDayDraft();
  const [dialog, select] = useState<DayItem | undefined>(() =>
    current?.original.user_id === user ? current.original : undefined,
  );
  function open(item?: DayItem) {
    drafts.delete("dday");
    select(item);
  }
  const [today, tick] = useState(() => localClock(new Date(), zone).date);
  const generation = useRef(0);
  const [layout, choose] = useState<Layout>("grid");
  const key = "days.dday.view." + user;
  const [order, setOrder] = useState(orders[0]);
  const sorted = useRef(false);
  const saveView = useCallback((name: string, value: string) => {
    void AsyncStorage.setItem(name, value).then(
      () => toast.success("설정이 변경되었습니다."),
      () => toast.error("D-Day 표시 설정을 저장하지 못했습니다."),
    );
  }, [toast]);
  const sort = useCallback(
    (o: string) => {
      sorted.current = true;
      setOrder(o);
      saveView(key + ".sort", o);
    },
    [key, saveView],
  );
  const touched = useRef(false);
  function view(v: Layout) {
    touched.current = true;
    choose(v);
    saveView(key, v);
  }
  const load = useCallback(async () => {
    const ticket = ++generation.current;
    try {
      const rows = await repo.read();
      if (ticket === generation.current) {
        set(rows);
        fail(false);
      }
    } catch {
      if (ticket === generation.current) fail(true);
    }
  }, [repo]);
  useEffect(() => {
    void AsyncStorage.getItem(key + ".sort")
      .then((o) => {
        if (!sorted.current && o && orders.includes(o)) setOrder(o);
      })
      .catch(() => {});
    void AsyncStorage.getItem(key)
      .then((v) => {
        if (!touched.current && v && Object.hasOwn(views, v))
          choose(v as Layout);
      })
      .catch(() => {});
    void load();
    void repo.cleanup().catch(() => {});
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      clearTimeout(timer);
      tick(localClock(new Date(), zone).date);
      timer = setTimeout(update, 60000 - (Date.now() % 60000));
    };
    update();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        update();
        void load();
      }
    });
    return () => {
      generation.current++;
      clearTimeout(timer);
      sub.remove();
      void Image.clearMemoryCache().catch(() => {});
    };
  }, [key, load, zone, repo]);
  const cards = useMemo(
    () => (items ?? []).map((d) => calculate(d, today)),
    [items, today],
  );
  const hero = useMemo(() => featured(cards, today), [cards, today]);
  function create() {
    open({
      ...initialDay(randomUUID(), user, today, swatches[0]),
      sort_order: (items?.length ?? 0) + 1,
    });
  }
  async function save(...args: Parameters<typeof repo.save>) {
    const result = await repo.save(...args);
    void flushDays();
    generation.current++;
    const old = items?.find((i) => i.id === result.id)?.background_image_path;
    set((list) => [
      ...(list ?? [])
        .filter((i) => i.id !== result.id)
        .map((i) =>
          result.is_featured && i.is_featured
            ? { ...i, is_featured: false, revision: i.revision + 1 }
            : i,
        ),
      result,
    ]);
    if (old && old !== result.background_image_path) void repo.clean(old);
    open(undefined);
    void load();
  }
  async function remove(d: DayItem) {
    await repo.remove(d);
    generation.current++;
    set((rows) => rows?.filter((i) => i.id !== d.id));
    await flushDays(d.id);
    open(undefined);
  }
  async function reorder(ids: string[]) {
    try {
      await repo.reorder(ids);
      toast.success("D-Day 순서가 변경되었습니다.");
    } catch (error) {
      toast.error("D-Day 순서를 저장하지 못했습니다.");
      throw error;
    }
    generation.current++;
    const positions = new Map(ids.map((id, i) => [id, i + 1]));
    set((list) =>
      list?.map((d) => ({
        ...d,
        sort_order: positions.get(d.id) ?? d.sort_order,
        revision: d.revision + 1,
      })),
    );
    void load();
  }
  return {
    items,
    failed,
    load,
    layout,
    order,
    sort,
    view,
    repo,
    dialog,
    open,
    today,
    cards,
    hero,
    create,
    save,
    remove,
    reorder,
  };
}
const Context = createContext<ReturnType<typeof useDayStore> | null>(null);
export function useDays() {
  const value = useContext(Context);
  if (!value) throw Error("DayProvider missing");
  return value;
}
export function DayProvider({ children }: PropsWithChildren) {
  const { userId, zone, preview } = useCalendar();
  const state = useDayStore(userId, preview, zone);
  return (
    <Context.Provider value={state}>
      {children}
      {state.dialog && <DayDialog original={state.dialog} />}
    </Context.Provider>
  );
}
