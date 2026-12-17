import { Platform } from "react-native";
import Constants from "expo-constants";
import { supabase } from "../auth/client";
import {
  channel,
  type Preferences,
  type Notice,
} from "../../../supabase/functions/_shared/plan";
import type { NotificationResponse, DevicePushToken } from "expo-notifications";

const os =
  Platform.OS === "web"
    ? null
    : (require("expo-notifications") as typeof import("expo-notifications"));
let active = "",
  tail = Promise.resolve();
export function serialize(fn: () => Promise<void>) {
  const next = tail.then(fn);
  tail = next.catch(() => {});
  return next;
}
export function activate(uid: string) {
  active = uid;
}
export function clearDevice() {
  active = "";
  return serialize(async () => {
    if (os) {
      await os.cancelAllScheduledNotificationsAsync();
      await os.dismissAllNotificationsAsync();
      await os.setBadgeCountAsync(0);
    }
  });
}
export async function routeDevice(
  check: boolean,
  remote = false,
  devicePushToken?: DevicePushToken,
) {
  const uid = active;
  let token: string | null = null;
  if (remote && os) {
    const projectId =
      Constants.easConfig?.projectId ||
      Constants.expoConfig?.extra?.eas?.projectId;
    if (!projectId) throw Error("project");
    token = (await os.getExpoPushTokenAsync({ projectId, devicePushToken }))
      .data;
    await serialize(async () => {
      if (!uid || uid !== active) throw Error("session");
      await os.cancelAllScheduledNotificationsAsync();
    });
  }
  if (remote && (!uid || uid !== active)) throw Error("session");
  const { data, error } = await supabase().rpc("days_notice_device", {
    p_token: token,
    p_check: check,
  });
  if (error) throw error;
  return Boolean(data);
}
export async function permission(p: Preferences, ask = false) {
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
  if (ask && status.status === "undetermined" && status.canAskAgain)
    status = await os.requestPermissionsAsync();
  return status.granted ? "granted" : status.status;
}
export function listen(
  open: (data: Record<string, unknown>) => void,
  refresh: () => void,
) {
  if (!os) return;
  const respond = (r: NotificationResponse) => {
    const data = r.notification.request.content.data;
    if (!active || !data || data.user_id !== active) return;
    os.clearLastNotificationResponse();
    open(data);
  };
  const sub = os.addNotificationResponseReceivedListener(respond);
  const incoming = os.addNotificationReceivedListener(refresh);
  const rotation = os.addPushTokenListener((token) => {
    const uid = active;
    void routeDevice(true)
      .then(async (remote) => {
        if (remote && uid && uid === active)
          await routeDevice(false, true, token);
      })
      .then(refresh, refresh);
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
