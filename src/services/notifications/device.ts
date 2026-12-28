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
let active = "",
  tail = Promise.resolve();
export function serialize(fn: () => Promise<void>) {
  const next = tail.then(fn);
  tail = next.catch(() => {});
  return next;
}
export function activate(uid: string) {
  if (uid !== active) lastRegistration = "";
  active = uid;
}
export function clearDevice() {
  active = "";
  lastRegistration = "";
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

export async function syncDelivery(
  uid: string,
  p: Preferences,
  status: string,
) {
  const local = (await AsyncStorage.getItem(optKey(uid))) === "local";
  const mode = delivery(p.enabled, status, local);
  if (!os || active !== uid) return false;
  await serialize(async () => {
    if (active !== uid) return;
    const key = uid + ":" + mode;
    if (lastRegistration === key) return;
    let token: string | null = null;
    if (mode === "push") {
      const projectId =
        Constants.easConfig?.projectId ||
        Constants.expoConfig?.extra?.eas?.projectId;
      if (!projectId) throw Error("project");
      token = (await os.getExpoPushTokenAsync({ projectId })).data;
    }
    if (active !== uid) return;
    if (mode !== "local") await os.cancelAllScheduledNotificationsAsync();
    const { data, error } = await supabase().rpc("days_notice_route", {
      p_owner: uid,
      p_token: token,
    });
    if (error || (!!token && !data)) throw Error("registration");
    if (active === uid) lastRegistration = key;
  });
  return !local;
}
export function invalidateRegistration() {
  lastRegistration = "";
}
let prompting: Promise<string> | undefined;
export function permission(p: Preferences = defaults, ask = false) {
  if (prompting) return prompting;
  if (!ask) return inspect(p, false);
  prompting = inspect(p, true).finally(() => {
    prompting = undefined;
  });
  return prompting;
}
async function inspect(p: Preferences, ask: boolean) {
  if (!os) return "web";
  if (Platform.OS === "android")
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
    if (!data.test) open(data);
  };
  const sub = os.addNotificationResponseReceivedListener(respond);
  const incoming = os.addNotificationReceivedListener(refresh);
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
  os.setNotificationHandler({
    handleNotification: async (n) => {
      const allowed =
        p.enabled &&
        active === user_id &&
        n.request.content.data?.user_id === user_id;
      return {
        shouldShowBanner: allowed,
        shouldShowList: allowed,
        shouldPlaySound: allowed && p.sound,
        shouldSetBadge: allowed && p.badge,
      };
    },
  });
  const next = new Map(
    rows
      .filter((n) => Date.parse(n.scheduled_at) > Date.now() + 500)
      .slice(0, 60)
      .map((n) => {
        const data = { ...n, user_id, channel: channel(p) };
        return [JSON.stringify(data), data];
      }),
  );
  for (const old of await os.getAllScheduledNotificationsAsync()) {
    const key = old.content.data?.key;
    if (typeof key === "string" && next.delete(key)) continue;
    await os.cancelScheduledNotificationAsync(old.identifier);
  }
  await os
    .setBadgeCountAsync(p.enabled && p.badge ? badge : 0)
    .catch(() => false);
  for (const [key, n] of next) {
    if (user_id !== active) return;
    await os.scheduleNotificationAsync({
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
  }
}
