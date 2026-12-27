import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useNetworkState } from "expo-network";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  friendKey,
  initial,
  type Preferences,
} from "@/services/friends/preferences";
import {
  entryState,
  backoff,
  restore,
  reconcile,
  stage,
  type Snapshot,
} from "@/services/friends/sync";
import { remote } from "@/services/friends/remote";

export function usePreferences(owner: string, preview: boolean) {
  const net = useNetworkState();
  const offline =
    net.isConnected === false || net.isInternetReachable === false;
  const [active, setActive] = useState(AppState.currentState !== "background");
  const [record, setRecord] = useState<Snapshot | null>(null);
  const [conflict, setConflict] = useState<Snapshot>();
  const [ready, loaded] = useState(false);
  const [checked, checkedServer] = useState(false);
  const [saving, saveBusy] = useState(false);
  const [message, report] = useState("");
  const [error, fail] = useState("");
  const [request, tick] = useState(0);
  const retry = useCallback(() => tick((v) => v + 1), []);
  const latest = useRef<Snapshot | null>(null);
  const lock = useRef(false);
  const attempt = useRef(0);
  const key = friendKey(owner);
  useEffect(() => {
    let live = true;
    async function start() {
      try {
        const cached = preview
          ? null
          : restore(owner, await AsyncStorage.getItem(key));
        if (live) {
          latest.current = cached;
          setRecord(cached);
        }
      } catch {
        if (live) fail("이 기기의 설정을 읽을 수 없어요.");
      } finally {
        if (live) loaded(true);
      }
    }
    void start();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") attempt.current = 0;
      setActive(s === "active");
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, [key, owner, preview]);

  // A local write immediately invalidates any older in-flight fetch. Storage writes
  // are enqueued in the same order as the local versions they represent.
  async function save(
    edit: Partial<Preferences>,
    resolution?: "local" | "server",
  ) {
    if (!ready || lock.current || (conflict && !resolution)) return false;
    lock.current = true;
    saveBusy(true);
    fail("");
    try {
      const next =
        conflict && resolution === "server"
          ? conflict
          : stage(
              owner,
              conflict && resolution === "local" ? conflict : latest.current,
              edit,
            );
      if (next === latest.current) return true;
      if (!preview) await AsyncStorage.setItem(key, JSON.stringify(next));
      latest.current = next;
      setRecord(next);
      setConflict(undefined);
      report(
        preview
          ? "미리보기에서만 적용됩니다."
          : next.pending
            ? "기기에 저장됨 · 동기화 대기 중"
            : "계정 설정을 적용했어요.",
      );
      attempt.current = 0;
      retry();
      return true;
    } catch {
      fail(
        "이 기기에 저장하지 못했어요. 저장 공간을 확인하고 다시 시도해 주세요.",
      );
      retry();
      return false;
    } finally {
      lock.current = false;
      saveBusy(false);
    }
  }
  useEffect(() => {
    if (offline) {
      attempt.current = 0;
      checkedServer(true);
    }
    if (!ready || !active || offline || preview || conflict) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const original = latest.current;
    const live = () =>
      !cancelled && !lock.current && latest.current === original;
    async function run() {
      try {
        const result = await reconcile(owner, original, remote, live);
        if (!live()) return;
        if (result.conflict) {
          // An explicit server decision wins at entry. Keep the local draft for MY.
          setConflict(result.conflict);
          checkedServer(true);
          return;
        }
        if (JSON.stringify(original) !== JSON.stringify(result.snapshot)) {
          await AsyncStorage.setItem(
            key,
            JSON.stringify(result.snapshot),
          ).catch(() => {
            fail("계정 설정은 확인했지만 이 기기에 보관하지 못했어요.");
          });
          if (!live()) return;
          latest.current = result.snapshot;
          setRecord(result.snapshot);
        }
        attempt.current = 0;
        checkedServer(true);
        report("계정과 동기화됨");
      } catch {
        if (!live()) return;
        checkedServer(true);
        report(
          original?.pending
            ? "기기에 저장됨 · 계정 동기화 실패"
            : "계정 설정을 불러오지 못했어요.",
        );
        if (attempt.current < 6)
          timer = setTimeout(retry, backoff(attempt.current++));
      }
    }
    // Coalesce consecutive switches after their durable local writes.
    if (original?.pending) timer = setTimeout(() => void run(), 350);
    else void run();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [owner, key, preview, ready, offline, active, conflict, request, retry]);

  const value = record?.value ?? initial;
  const entry = entryState(
    preview,
    ready,
    checked,
    offline,
    conflict ?? record,
  );
  const status = preview
    ? "미리보기에서만 적용됩니다."
    : offline
      ? record?.pending
        ? "오프라인 · 기기에 저장됨 · 동기화 대기 중"
        : "오프라인"
      : message;
  return {
    value,
    ready,
    active,
    offline,
    saving,
    save,
    error,
    status,
    retry,
    conflict,
    pending: !!record?.pending && !preview,
    entry,
    onboarding: entry === "choose",
  };
}
