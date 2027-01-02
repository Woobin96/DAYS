import { useDaysToast } from "@/components/DaysToast";
import { AppModal } from "@/components/Motion";
import { PushDiagnosis } from "./PushDiagnosis";
import { useRoutine } from "../routine/Store";
import { useTogether } from "../together/Store";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import {
  AppState,
  FlatList,
  Linking,
  Platform,
  Pressable,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Feather from "@expo/vector-icons/Feather";
import { useRouter } from "expo-router";
import { resolveOccurrence } from "@/services/notifications/occurrence";
import { onHistory } from "@/services/notifications/link";
import { useNetworkState } from "expo-network";
import {
  AppButton,
  AppCard,
  AppChip,
  AppHeader,
  AppIconButton,
  AppText,
  EmptyState,
  LoadingIndicator,
  Row,
} from "@/components";
import { useTheme } from "@/theme";
import { localClock, shiftDay } from "@/utils/dates";
import { supabase } from "@/services/auth/client";
import { expandTasks } from "@/services/task/logic";
import { pageSize } from "@/services/task/repository";
import { useTasks } from "../task/Store";
import { useDays } from "../dday/Store";
import { useCalendar } from "../calendar/Store";
import { Item, Hint } from "../account/Parts";
import { PickerField } from "@/components/PickerField";
import { changed, clockOK } from "./RuleEditor";
import {
  defaults,
  plan,
  type Preferences,
  type Notice,
} from "../../../supabase/functions/_shared/plan";
import {
  activate,
  listen,
  permission,
  reconcile,
  syncDelivery,
  selectDelivery,
  serialize,
} from "@/services/notifications/device";
type Entry = Notice & { id: string; read_at: string | null };
const filters = ["전체", "Calendar", "D-Day", "Task"];
function useNotices() {
  const toast = useDaysToast();
  const { pair, switchMode } = useTogether();
  const routine = useRoutine();
  const cal = useCalendar(),
    tasks = useTasks(),
    dd = useDays(),
    router = useRouter();
  const { userId: uid, preview } = cal;
  const [prefs, set] = useState(defaults),
    [status, show] = useState(""),
    [remote, mode] = useState(true),
    [busy, wait] = useState(false);
  const [deliveryError, setDeliveryError] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [loading, loadingState] = useState(false);
  const [rows, list] = useState<Entry[]>([]),
    [more, next] = useState(false),
    [count, badge] = useState(0);
  const [filter, select] = useState(0),
    [limit, size] = useState(30),
    [epoch, bump] = useState(0),
    [visible, display] = useState(false);
  const [error, fail] = useState(""),
    [pending, jump] = useState<Record<string, unknown>>();
  const { isConnected } = useNetworkState();
  const refresh = () => bump((x) => x + 1);
  useEffect(() => {
    if (preview) return;
    activate(uid);
    const stop = listen(jump, refresh);
    const unlink = onHistory(jump);
    const foreground = AppState.addEventListener("change", (x) => {
      if (x === "active") refresh();
    });
    const tick = setInterval(() => {
      if (AppState.currentState === "active") refresh();
    }, 60000);
    changed.add(refresh);
    return () => {
      clearInterval(tick);
      unlink();
      foreground.remove();
      changed.delete(refresh);
      stop?.();
    };
  }, [uid, preview]);
  useEffect(() => {
    if (preview) return;
    let live = true;
    loadingState(true);
    const db = supabase();
    const run = async () => {
      if (!status) show(await permission(defaults));
      const pref = await db
        .from("notification_preferences")
        .select()
        .eq("user_id", uid)
        .maybeSingle();
      if (pref.error) throw pref.error;
      const p: Preferences = { ...defaults, ...pref.data };
      const os = await permission(p);
      if (!live) return;
      set(p);
      show(os);
      let push = true;
      if (Platform.OS !== "web" && !busy) {
        try {
          push = await syncDelivery(uid, p, os);
          if (live) {
            mode(push);
            setDeliveryError(false);
          }
        } catch {
          if (live) setDeliveryError(true);
          push = true;
        }
      }
      if (!live) return;
      let query = db
        .from("notification_history")
        .select()
        .eq("user_id", uid)
        .order("scheduled_at", { ascending: false })
        .order("id");
      if (filter)
        query = query.in(
          "kind",
          filter === 1
            ? ["calendar", "google"]
            : [filter === 2 ? "dday" : "task"],
        );
      const [history, unread] = await Promise.all([
        query.limit(limit + 1),
        db
          .from("notification_history")
          .select("id", { count: "exact", head: true })
          .eq("user_id", uid)
          .is("read_at", null),
      ]);
      if (history.error || unread.error) throw Error();
      if (!live) return;
      badge(unread.count || 0);
      list(history.data.slice(0, limit));
      next(history.data.length > limit);
      if (Platform.OS !== "web") {
        const local =
          p.enabled && (os === "granted" || os === "limited") && !push;
        const snapshot = local
          ? await db.rpc("days_notice_sources", { owner_id: uid })
          : { data: [], error: null };
        if (snapshot.error) throw snapshot.error;
        const now = Date.now();
        const upcoming: Notice[] = [];
        for (
          let day = 0;
          snapshot.data.length && day < 366 && upcoming.length < 60;
          day += 32
        ) {
          upcoming.push(
            ...plan(
              snapshot.data,
              p,
              now + day * 86400000,
              now + Math.min(day + 32, 366) * 86400000,
            ),
          );
        }
        if (live && !busy)
          await serialize(() =>
            live
              ? reconcile(uid, p, upcoming, unread.count || 0)
              : Promise.resolve(),
          );
      }
      if (live && !busy) fail("");
    };
    void run()
      .finally(() => {
        if (live) loadingState(false);
      })
      .catch(() => {
        if (live)
          fail("알림을 갱신하지 못했습니다. 네트워크 연결을 확인해 주세요.");
      });
    return () => {
      live = false;
    };
  }, [
    uid,
    preview,
    epoch,
    cal.range,
    tasks.page,
    dd.items,
    isConnected,
    busy,
    limit,
    filter,
  ]);
  async function save(v: Partial<Preferences>, push = remote) {
    if (busy || preview) return;
    wait(true);
    setSaveError("");
    try {
      const p = { ...prefs, ...v };
      if (
        p.enabled &&
        Platform.OS !== "web" &&
        (v.enabled || (push && !remote))
      ) {
        const os = await permission(p, true);
        show(os);
      }
      if (Object.keys(v).length) {
        const { error } = await supabase()
          .from("notification_preferences")
          .upsert({ ...v, user_id: uid });
        if (error) throw error;
      }
      if (Platform.OS !== "web" && push !== remote)
        await selectDelivery(uid, push);
      set(p);
      refresh();
      toast.success("알림 설정이 저장되었습니다.");
    } catch {
      const message =
        "알림 설정을 저장하지 못했습니다. 권한과 연결을 확인해 주세요.";
      setSaveError(message);
      toast.error(message);
    } finally {
      wait(false);
    }
  }
  async function read(id?: string) {
    if (preview) return;
    let q = supabase()
      .from("notification_history")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", uid)
      .is("read_at", null);
    if (id) q = q.eq("id", id);
    if ((await q).error) {
      fail("읽음 상태를 저장하지 못했어요.");
      if (!id) toast.error("읽음 상태를 저장하지 못했습니다.");
    } else {
      if (!id) toast.success("모든 알림을 읽음으로 표시했습니다.");
      refresh();
    }
  }
  useEffect(() => {
    if (
      !pending ||
      preview ||
      (!cal.categories.length && !cal.failure) ||
      (!dd.items && !dd.failed)
    )
      return;
    let live = true;
    async function move(data: Record<string, unknown>) {
      const id = String(data.history || "");
      const n: Notice = id
        ? (
            await supabase()
              .from("notification_history")
              .select()
              .eq("user_id", uid)
              .eq("id", id)
              .single()
          ).data
        : data;
      if (!n || !live) throw Error();
      if (id) void read(id);
      const day = n.day;
      if (n.kind === "task" && n.source.startsWith("routine:")) {
        routine.open(n.source.split(":")[1], day);
        display(false);
        return;
      }
      if (n.calendar_id?.startsWith("our:")) {
        if (pair && "our:" + pair.id === n.calendar_id) {
          switchMode(true);
          display(false);
          router.navigate("/");
        }
        return;
      }
      if (n.kind === "dday") {
        const item = dd.items?.find((x) => x.id === n.source);
        if (!item) throw Error();
        router.navigate("/dday");
        dd.open(item);
      } else if (n.kind === "task") {
        const q = { scope: "all" as const, from: day, to: shiftDay(day, 1) };
        let after: string | null = null;
        for (;;) {
          const items = await tasks.page(q, after);
          if (!live) return;
          const master = items.find((x) => x.id === n.source);
          if (master) {
            const row = expandTasks(master, q).find(
              (x) => !x.day || x.due_date === day,
            );
            if (!row) throw Error();
            routine.setActive(false);
            router.navigate("/task");
            tasks.open({ kind: "detail", row });
            break;
          }
          if (items.length < pageSize) throw Error();
          after = items[items.length - 1].id;
        }
      } else {
        const rows = await cal.range(day, shiftDay(day, 1));
        if (!live) return;
        let event = rows.find((x) =>
          n.kind === "google"
            ? x.externalEventId === n.source && x.sourceId === n.calendar_id
            : x.master.id === n.source,
        );
        if (!event && n.kind === "calendar") {
          event = await resolveOccurrence(
            uid,
            n.source,
            day,
            cal.categories,
            cal.zone,
          );
          if (!live) return;
        }
        router.navigate({ pathname: "/calendar", params: { date: day } });
        if (!event) throw Error();
        cal.open({ event, date: day });
      }
      display(false);
    }
    void move(pending)
      .catch(() => {
        if (live) {
          router.navigate("/calendar");
          fail("항목이 삭제되었거나 지금 열 수 없습니다.");
          display(true);
        }
      })
      .finally(() => {
        if (live) jump(undefined);
      });
    return () => {
      live = false;
    };
  }, [
    pending,
    dd.items,
    dd.failed,
    cal.range,
    cal.categories,
    tasks.page,
    pair,
  ]);
  return {
    uid,
    prefs,
    deliveryError,
    saveError,
    status,
    remote,
    busy,
    save,
    count,
    loading,
    rows: rows.filter(
      (n) =>
        !n.calendar_id?.startsWith("our:") ||
        n.calendar_id === "our:" + pair?.id,
    ),
    more,
    filter,
    visible,
    display,
    read,
    refresh,
    error,
    preview,
    open: (n: Entry) => jump({ history: n.id }),
    filterBy: (i: number) => {
      list([]);
      next(false);
      select(i);
      size(30);
    },
    load: () => size((x) => x + 30),
  };
}
const Context = createContext<ReturnType<typeof useNotices> | null>(null);
export function usePreferredZone() {
  return useContext(Context)?.prefs.zone ?? defaults.zone;
}
export function NoticeHost({ children }: PropsWithChildren) {
  const value = useNotices();
  return (
    <Context.Provider value={value}>
      {children}
      {value.visible && <Center />}
    </Context.Provider>
  );
}
export function NoticeBell() {
  const n = useContext(Context)!,
    { colors } = useTheme();
  return (
    <View>
      <AppIconButton
        label={n.count ? "알림, 읽지 않음 " + n.count + "개" : "알림"}
        icon="bell"
        onPress={() => {
          n.display(true);
          n.refresh();
        }}
      />
      {n.count > 0 && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 8,
            right: 9,
            width: 9,
            height: 9,
            borderRadius: 5,
            backgroundColor: colors.primary,
          }}
        />
      )}
    </View>
  );
}
function Center() {
  const n = useContext(Context)!,
    { colors } = useTheme();
  const today = localClock(new Date(), n.prefs.zone).date;
  const group = (r: Entry) => {
    const day = localClock(new Date(r.scheduled_at), n.prefs.zone).date;
    return day === today
      ? "오늘"
      : day === shiftDay(today, -1)
        ? "어제"
        : "이전";
  };
  const close = () => n.display(false);
  return (
    <AppModal visible onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <FlatList
          style={{ flex: 1 }}
          contentContainerStyle={{
            maxWidth: 620,
            width: "100%",
            alignSelf: "center",
            padding: 20,
            gap: 12,
          }}
          data={n.rows}
          keyExtractor={(x) => x.id}
          ListHeaderComponent={
            <View style={{ gap: 12 }}>
              <AppHeader
                title="알림함"
                right={<AppIconButton icon="x" label="닫기" onPress={close} />}
              />
              <AppButton
                tone="quiet"
                label="전체 읽음 처리"
                onPress={n.count ? () => void n.read() : undefined}
              />
              <Row style={{ flexWrap: "wrap" }}>
                {filters.map((s, i) => (
                  <AppChip
                    key={s}
                    label={s}
                    selected={i === n.filter}
                    onPress={() => n.filterBy(i)}
                  />
                ))}
              </Row>
              {!!n.error && (
                <>
                  <Hint error>{n.error}</Hint>
                  <AppButton label="다시 시도" onPress={n.refresh} />
                </>
              )}
            </View>
          }
          renderItem={({ item, index }) => (
            <View style={{ gap: 10 }}>
              {(!index || group(n.rows[index - 1]) !== group(item)) && (
                <AppText variant="h3">{group(item)}</AppText>
              )}
              <Pressable
                accessibilityRole="button"
                onPress={() => n.open(item)}
              >
                <View
                  style={{
                    paddingVertical: 12,
                    borderBottomWidth: 1,
                    borderColor: colors.border,
                  }}
                >
                  <Row>
                    <Feather
                      size={20}
                      name={
                        item.kind === "task"
                          ? "check-square"
                          : item.kind === "dday"
                            ? "heart"
                            : "calendar"
                      }
                      color={item.read_at ? colors.muted : colors.primary}
                    />
                    <View style={{ flex: 1, gap: 4 }}>
                      <AppText variant="large">{item.title}</AppText>
                      <AppText>{item.detail}</AppText>
                      <Hint>
                        {item.read_at ? "읽음" : "읽지 않음"} ·{" "}
                        {new Date(item.scheduled_at).toLocaleString("ko-KR")}
                      </Hint>
                    </View>
                  </Row>
                </View>
              </Pressable>
            </View>
          )}
          ListEmptyComponent={
            n.error ? undefined : n.loading ? (
              <LoadingIndicator />
            ) : (
              <EmptyState icon="bell" message="새로운 알림이 없어요." />
            )
          }
          ListFooterComponent={
            n.more && n.loading ? (
              <LoadingIndicator />
            ) : n.more ? (
              <AppButton label="더 보기" onPress={n.load} />
            ) : undefined
          }
        />
      </SafeAreaView>
    </AppModal>
  );
}
function TimeField({
  label,
  value,
  update,
}: {
  label: string;
  value: string;
  update: (t: string) => void;
}) {
  const [hour, minute] = value.split(":").map(Number);
  function adjust(minutes: number) {
    const total = (hour * 60 + minute + minutes + 1440) % 1440;
    update(
      [Math.floor(total / 60), total % 60]
        .map((n) => String(n).padStart(2, "0"))
        .join(":"),
    );
  }
  return (
    <View style={{ gap: 8 }}>
      <PickerField time label={label} value={value} update={update} />
      {clockOK(value) ? (
        <Row style={{ flexWrap: "wrap" }}>
          {[-60, -5, 5, 60].map((step) => (
            <AppButton
              key={step}
              label={
                (step > 0 ? "+" : "−") +
                (Math.abs(step) === 60 ? "1시간" : "5분")
              }
              onPress={() => adjust(step)}
            />
          ))}
        </Row>
      ) : (
        <Hint error>시간을 다시 선택해 주세요.</Hint>
      )}
    </View>
  );
}
export function DeveloperPushTools() {
  const n = useContext(Context)!;
  if (n.preview || Platform.OS === "web")
    return (
      <Hint>
        서버 푸시 진단과 테스트 알림은 로그인한 모바일 기기에서 이용할 수
        있습니다.
      </Hint>
    );
  if (!n.status)
    return n.error ? (
      <AppButton label="다시 시도" onPress={n.refresh} />
    ) : (
      <LoadingIndicator />
    );
  return (
    <PushDiagnosis key={n.uid} uid={n.uid} p={n.prefs} refresh={n.refresh} />
  );
}
export function NoticeSettings() {
  const n = useContext(Context)!,
    p = n.prefs;
  const [start, a] = useState<string>(),
    [end, b] = useState<string>(),
    [clock, c] = useState<string>();
  const from = start ?? p.starts.slice(0, 5),
    to = end ?? p.ends.slice(0, 5),
    defaultTime = clock ?? p.default_clock.slice(0, 5);
  const blocked = n.busy || n.loading || !!n.error;
  if (!n.preview && !n.status)
    return n.error ? (
      <>
        <Hint error>{n.error}</Hint>
        <AppButton label="다시 시도" onPress={n.refresh} />
      </>
    ) : (
      <LoadingIndicator />
    );
  if (n.preview) return <Hint>로그인 후 이용할 수 있습니다.</Hint>;
  return (
    <>
      {Platform.OS === "web" ? (
        <Hint>
          웹은 앱 내 알림 센터만 지원합니다. 브라우저 푸시는 지원하지 않습니다.
        </Hint>
      ) : (
        <>
          <Hint>
            알림 권한 ·{" "}
            {n.status === "granted"
              ? "허용됨"
              : n.status === "limited"
                ? "허용됨 · 소리 또는 배지 제한"
                : n.status === "denied"
                  ? "차단됨"
                  : "허용 필요"}
          </Hint>
          {n.status === "denied" && (
            <Hint error>
              기기 알림이 꺼져 있어요. 알림을 받으려면 시스템 설정에서 DAYS
              알림을 허용해 주세요.
            </Hint>
          )}
          {n.status === "undetermined" && p.enabled && (
            <AppButton
              label="알림 권한 요청"
              onPress={
                blocked ? undefined : () => void n.save({ enabled: true })
              }
            />
          )}
          <AppButton
            label="기기 설정 열기"
            onPress={() => void Linking.openSettings().catch(() => {})}
          />
          {!n.remote &&
            !n.deliveryError &&
            n.status === "granted" &&
            p.enabled && (
              <AppButton
                label="기기 예약에서 서버 푸시로 전환"
                onPress={blocked ? undefined : () => void n.save({}, true)}
              />
            )}
          {n.deliveryError && (
            <>
              <Hint error>
                기기 알림 연결을 확인하지 못했어요. 네트워크 복구 후 다시
                시도합니다.
              </Hint>
              <AppButton label="다시 연결" onPress={n.refresh} />
            </>
          )}
        </>
      )}
      {(
        [
          "enabled",
          "calendar",
          "dday",
          "task",
          "repeating",
          "sound",
          "vibration",
          "badge",
          "quiet",
        ] as const
      ).map((key, i) => (
        <Item
          key={key}
          label={
            [
              "전체 알림",
              "Calendar 알림",
              "D-Day 알림",
              "Task 알림",
              "반복 일정 알림",
              "알림 소리",
              "진동",
              "앱 아이콘 배지",
              "방해 금지 시간",
            ][i]
          }
          selected={p[key]}
          muted={blocked}
          toggle={(v) => void n.save({ [key]: v })}
        />
      ))}
      {(n.busy || n.loading) && <LoadingIndicator />}
      <Item
        label="Google Calendar 일정 알림"
        selected={p.google}
        muted={blocked || !p.enabled || !p.calendar}
        toggle={(google) => void n.save({ google })}
      />
      <Item
        label="FRIENDS 캐릭터 표시"
        selected={p.show_friend}
        muted={blocked}
        toggle={(show_friend) => void n.save({ show_friend })}
      />
      <Hint>선택한 FRIENDS 캐릭터를 알림에 함께 표시합니다.</Hint>
      <Item
        label="알림 내용 숨기기"
        selected={p.hide_content}
        muted={blocked}
        toggle={(hide_content) => void n.save({ hide_content })}
      />
      <Hint>시간 지정 일정 기본 알림 · 시작 {p.timed_minutes}분 전</Hint>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {[0, 5, 10, 15, 30, 60].map((minutes) => (
          <AppChip
            key={minutes}
            label={minutes === 0 ? "시작 시각" : minutes + "분 전"}
            selected={p.timed_minutes === minutes}
            onPress={
              blocked
                ? undefined
                : () => void n.save({ timed_minutes: minutes })
            }
          />
        ))}
      </View>
      <TimeField label="기본 알림 시간" value={defaultTime} update={c} />
      <Hint>
        D-Day와 기념일은 이 시간에 알려드려요. 개별 설정이 없는 종일 일정과
        날짜만 있는 할 일에도 적용해요.
      </Hint>
      <Hint>시간대 · {p.zone} · 방해 금지 시간에는 알림을 건너뜁니다.</Hint>
      <AppButton
        label="현재 기기 시간대 사용"
        onPress={() =>
          void n.save({
            zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          })
        }
      />
      {p.quiet && (
        <>
          <TimeField label="시작 시간" value={from} update={a} />
          <TimeField label="종료 시간" value={to} update={b} />
          {from === to && (
            <Hint error>시작과 종료 시간을 다르게 선택해 주세요.</Hint>
          )}
        </>
      )}
      <AppButton
        label="시간 저장"
        onPress={
          !blocked &&
          clockOK(defaultTime) &&
          (!p.quiet || (clockOK(from) && clockOK(to) && from !== to))
            ? () =>
                void n.save({
                  default_clock: defaultTime,
                  ...(p.quiet ? { starts: from, ends: to } : {}),
                })
            : undefined
        }
      />
      {!!n.saveError && <Hint error>{n.saveError}</Hint>}
      {!!n.error && (
        <>
          <Hint error>{n.error}</Hint>
          <AppButton label="다시 시도" onPress={n.refresh} />
        </>
      )}
    </>
  );
}
