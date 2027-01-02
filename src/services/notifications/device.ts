import {
  variants,
  testMessage,
} from "../../../supabase/functions/_shared/push";
import { storage } from "@/storage/session";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { shouldAsk, delivery } from "./policy";
import { Platform, NativeModules, AppState } from "react-native";
import Constants from "expo-constants";
import { supabase } from "../auth/client";
import {
  channel,
  defaults,
  type Preferences,
  type Notice,
} from "../../../supabase/functions/_shared/plan";
import type { NotificationResponse } from "expo-notifications";

const os =
  Platform.OS === "web"
    ? null
    : (require("expo-notifications") as typeof import("expo-notifications"));
let lastRegistration = "";
let accountGeneration = 0;
let active = "",
  tail = Promise.resolve();
export function serialize(fn: () => Promise<void>) {
  const next = tail.then(fn);
  tail = next.catch(() => {});
  return next;
}
let presentation: Preferences | undefined;
export const probeKey = (uid: string) => "days.probe." + uid;
// Do not wait for token registration, feed fetch or reconciliation to install the handler.
os?.setNotificationHandler({
  handleNotification: async (n) => {
    const allowed =
      !!active &&
      presentation?.enabled !== false &&
      n.request.content.data?.user_id === active;
    return {
      shouldShowBanner: allowed,
      shouldShowList: allowed,
      shouldPlaySound: allowed && !!presentation?.sound,
      shouldSetBadge: allowed && !!presentation?.badge,
    };
  },
});
export function activate(uid: string) {
  if (uid !== active) {
    accountGeneration++;
    lastRegistration = "";
    presentation = undefined;
    evidence = undefined;
    if (active && os)
      void Promise.resolve(storage.removeItem(probeKey(active))).catch(
        () => {},
      );
  }
  active = uid;
}
export function clearDevice() {
  activate("");
  return serialize(async () => {
    if (os) {
      await os.cancelAllScheduledNotificationsAsync();
      await os.dismissAllNotificationsAsync();
      await os.setBadgeCountAsync(0);
    }
  });
}
export async function routeDevice(_remove: false) {
  const uid = active;
  activate("");
  if (!uid || !os) return;
  await serialize(async () => {
    const { error } = await supabase().rpc("days_notice_route", {
      p_owner: uid,
      p_token: null,
    });
    if (error)
      await supabase().rpc("days_notice_device", {
        p_token: null,
        p_check: false,
      });
  });
}

const optKey = (uid: string) => "days.remote." + uid;
export async function selectDelivery(uid: string, remote: boolean) {
  if (active !== uid) throw Error("session");
  await AsyncStorage.setItem(optKey(uid), remote ? "remote" : "local");
  lastRegistration = "";
}

export function assertActive(uid: string) {
  if (!uid || active !== uid) throw Error("session");
}
export async function isLocal(uid: string) {
  return (await AsyncStorage.getItem(optKey(uid))) === "local";
}
async function bounded<T>(request: Promise<T>, code: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Error(code)), 12000);
      }),
    ]);
  } catch {
    throw Error(code);
  } finally {
    clearTimeout(timer);
  }
}
export async function installationToken() {
  if (!os) throw Error("platform");
  const projectId =
    Constants.easConfig?.projectId ||
    Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) throw Error("project");
  const devicePushToken = await bounded(os.getDevicePushTokenAsync(), "native");
  return (
    await bounded(
      os.getExpoPushTokenAsync({ projectId, devicePushToken }),
      "expo",
    )
  ).data;
}

export async function syncDelivery(
  uid: string,
  p: Preferences,
  status: string,
) {
  // A sign-out and re-login can reuse the same user id during token lookup.
  if (!os || active !== uid) return false;
  const generation = accountGeneration;
  const stale = () => active !== uid || generation !== accountGeneration;
  presentation = p;
  const local = await isLocal(uid);
  const mode = delivery(p.enabled, status, local);
  if (stale()) return false;
  await serialize(async () => {
    if (stale()) return;
    const key = uid + ":" + mode;
    if (lastRegistration === key) return;
    let token: string | null = null;
    if (mode === "push") {
      await ensureChannel(p);
      if (stale()) return;
      token = await installationToken();
    }
    if (stale()) return;
    if (mode !== "local") await os.cancelAllScheduledNotificationsAsync();
    if (stale()) return;
    const { data, error } = await supabase().rpc("days_notice_route", {
      p_owner: uid,
      p_token: token,
    });
    if (error || (!!token && !data)) throw Error("registration");
    if (!stale()) lastRegistration = key;
  });
  return !stale() && !local;
}
export function invalidateRegistration() {
  lastRegistration = "";
}
let prompting: Promise<string> | undefined;
export function permission(p: Preferences = defaults, ask = false) {
  if (prompting)
    return prompting.then(async (status) => {
      await ensureChannel(p);
      return status;
    });
  if (!ask) return inspect(p, false);
  prompting = inspect(p, true).finally(() => {
    prompting = undefined;
  });
  return prompting;
}
export async function ensureChannel(p: Preferences) {
  if (os && Platform.OS === "android" && Number(Platform.Version) >= 26)
    await os.setNotificationChannelAsync(channel(p), {
      name:
        "DAYS · " +
        (p.sound ? "소리" : "무음") +
        " · " +
        (p.vibration ? "진동" : "진동 끔") +
        " · " +
        (p.badge ? "배지" : "배지 끔"),
      importance: os.AndroidImportance.HIGH,
      sound: p.sound ? "default" : null,
      enableVibrate: p.vibration,
      showBadge: p.badge,
    });
}
async function inspect(p: Preferences, ask: boolean) {
  if (!os) return "web";
  await ensureChannel(p);
  let status = await os.getPermissionsAsync();
  const key = "days.notice.prompt.v2";
  const asked = ask && (await AsyncStorage.getItem(key)) === "yes";
  if (
    ask &&
    AppState.currentState === "active" &&
    shouldAsk(
      Platform.OS,
      Number(Platform.Version),
      status.status,
      status.canAskAgain,
      asked,
      Platform.OS === "android"
        ? NativeModules.DaysNoticeHistory?.asked
        : undefined,
    )
  ) {
    status = await os.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: true, allowSound: true },
    });
    await AsyncStorage.setItem(key, "yes");
  }
  if (status.granted) {
    if (status.ios && status.ios.allowsAlert === false) return "denied";
    if (status.ios && (!status.ios.allowsBadge || !status.ios.allowsSound))
      return "limited";
    return "granted";
  }
  return status.canAskAgain ? status.status : "denied";
}
let evidence:
  { uid: string; id: string; stage: "received" | "opened" } | undefined;
export async function observeTest(uid: string, id: string) {
  assertActive(uid);
  if (
    evidence?.uid === uid &&
    evidence.id === id &&
    evidence.stage === "opened"
  )
    return "opened";
  const shown = await os
    ?.getPresentedNotificationsAsync()
    .catch(() => undefined);
  if (
    shown?.some(
      ({
        request: {
          content: { data, title, body },
        },
      }) =>
        data?.user_id
          ? data.user_id === uid && data.test === "remote" && data.probe === id
          : // FCM can construct the tray entry without Expo's marshalled request.
            variants.some((variant) => {
              const sample = testMessage(variant, id);
              return title === sample.title && body === sample.body;
            }),
    )
  )
    return "shown";
  if (evidence?.uid === uid && evidence.id === id) return evidence.stage;
  return shown ? "unknown" : "unavailable";
}
export function listen(
  open: (data: Record<string, unknown>) => void,
  refresh: () => void,
) {
  if (!os) return;
  const respond = (r: NotificationResponse) => {
    const data = r.notification.request.content.data;
    if (!active) return;
    os.clearLastNotificationResponse();
    if (!data || data.user_id !== active) return;
    if (data.test === "remote" && typeof data.probe === "string")
      evidence = { uid: active, id: data.probe, stage: "opened" };
    if (!data.test) open(data);
  };
  const sub = os.addNotificationResponseReceivedListener(respond);
  const incoming = os.addNotificationReceivedListener((n) => {
    const data = n.request.content.data;
    if (
      active &&
      data?.user_id === active &&
      data.test === "remote" &&
      typeof data.probe === "string" &&
      !(evidence?.id === data.probe && evidence.stage === "opened")
    )
      evidence = { uid: active, id: data.probe, stage: "received" };
    refresh();
  });
  const rotation = os.addPushTokenListener(() => {
    invalidateRegistration();
    refresh();
  });
  const last = os.getLastNotificationResponse();
  if (last) respond(last);
  return () => {
    rotation.remove();
    sub.remove();
    incoming.remove();
  };
}
export async function reconcile(
  user_id: string,
  p: Preferences,
  rows: Notice[],
  badge: number,
) {
  if (!os || user_id !== active) return;
  const generation = accountGeneration;
  const stale = () => generation !== accountGeneration;
  const cutoff = Date.now() + 500;
  const next = new Map(
    rows
      .filter((n) => Date.parse(n.scheduled_at) > cutoff)
      .slice(0, 60)
      .map((n) => {
        const data = { ...n, user_id, channel: channel(p) };
        return [JSON.stringify(data), data];
      }),
  );
  for (const old of await os.getAllScheduledNotificationsAsync()) {
    if (stale()) return;
    const key = old.content.data?.key;
    if (typeof key === "string" && next.delete(key)) continue;
    await os.cancelScheduledNotificationAsync(old.identifier);
  }
  // Expo Android BadgeHelper calls NotificationManager.cancelAll() on zero.
  // Routine feed refresh must not dismiss the user's system notifications.
  const count = p.enabled && p.badge ? badge : 0;
  if (!stale() && (Platform.OS !== "android" || count > 0))
    await os.setBadgeCountAsync(count).catch(() => false);
  for (const [key, n] of next) {
    if (stale()) return;
    const identifier = await os.scheduleNotificationAsync({
      content: {
        title: n.title,
        body: n.detail,
        data: { ...n, key },
        sound: p.sound ? "default" : false,
        ...(p.badge ? { badge: badge + 1 } : {}),
      },
      trigger: {
        type: os.SchedulableTriggerInputTypes.DATE,
        date: new Date(n.scheduled_at),
        channelId: channel(p),
      },
    });
    // A native schedule may finish after logout. Remove only our own request.
    if (stale()) {
      await os.cancelScheduledNotificationAsync(identifier);
      return;
    }
  }
}
