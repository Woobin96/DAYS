// Exercise the same services as the settings screen without React Native or a network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import * as push from "../supabase/functions/_shared/push.ts";
import * as plan from "../supabase/functions/_shared/plan.ts";
import * as policy from "../src/services/notifications/policy.ts";

function setup() {
  const prefs = { ...plan.defaults, sound: false };
  const state = {
    granted: true,
    importance: 6,
    saved: new Map(),
    created: [],
    called: [],
    shown: [],
    rpc: [],
    channel: "days-011",
  };
  const os = {
    AndroidImportance: { HIGH: 6, NONE: 2 },
    setNotificationHandler: (h) => (state.handler = h.handleNotification),
    getPermissionsAsync: async () => ({
      granted: state.granted,
      status: state.granted ? "granted" : "denied",
    }),
    setNotificationChannelAsync: async (id) => state.created.push(id),
    getNotificationChannelAsync: async (id) => ({
      id,
      importance: state.importance,
    }),
    getDevicePushTokenAsync: async () => ({ data: "private-native" }),
    getExpoPushTokenAsync: async ({ devicePushToken }) => {
      assert.equal(devicePushToken.data, "private-native");
      if (state.reject) throw Error("sensitive provider message");
      return { data: "private-expo" };
    },
    getPresentedNotificationsAsync: async () => state.shown,
    getAllScheduledNotificationsAsync: async () => [],
    setBadgeCountAsync: async (count) => {
      state.badge = count;
      if (count === 0) state.shown = [];
      return true;
    },
    dismissAllNotificationsAsync: async () => {
      state.shown = [];
    },
    cancelAllScheduledNotificationsAsync: async () => {},
    addNotificationReceivedListener: (fn) => {
      state.receive = fn;
    },
    addNotificationResponseReceivedListener: (fn) => {
      state.open = fn;
    },
    addPushTokenListener: () => {},
    clearLastNotificationResponse: () => {},
    getLastNotificationResponse: () => null,
  };
  const storage = {
    setItem: async (k, v) => state.saved.set(k, v),
    getItem: async (k) => state.saved.get(k),
    removeItem: async (k) => state.saved.delete(k),
  };
  const db = {
    rpc: async (name, b) => {
      state.rpc.push(b.p_token);
      return { data: !!b.p_token };
    },
    functions: {
      invoke: async (path, { body }) => {
        state.called.push(path);
        assert.equal(body.digest, "hash");
        if (path.endsWith("/check"))
          return { data: { channelId: state.channel } };
        if (path.endsWith("/test") && state.sendError)
          return { data: { error: state.sendError } };
        if (path.endsWith("/test"))
          return {
            data: {
              queued: true,
              id: "test-123456",
              proof: "hidden",
              ticket: "hidden",
              expires: Date.now() + 60000,
            },
          };
        return { data: state.receipt ?? { receipt: "accepted" } };
      },
    },
  };
  const deps = {
    "expo-notifications": os,
    "expo-application": {
      applicationId: "app",
      nativeApplicationVersion: "0.2.2",
      nativeBuildVersion: "13",
    },
    "@/constants/brand.json": { identifier: "app" },
    "react-native": {
      NativeModules: {},
      Platform: { OS: "android", Version: 36 },
      AppState: { currentState: "active" },
    },
    "expo-constants": { easConfig: { projectId: "mock" } },
    "expo-crypto": {
      digestStringAsync: async () => "hash",
      CryptoDigestAlgorithm: { SHA256: "sha256" },
    },
    "@react-native-async-storage/async-storage": storage,
    "@/storage/session": { storage },
    "../auth/client": { supabase: () => db },
    "../../../supabase/functions/_shared/plan": plan,
    "../../../supabase/functions/_shared/push": push,
    "./policy": policy,
  };
  function load(name) {
    const source = readFileSync(
      new URL("../src/services/notifications/" + name + ".ts", import.meta.url),
      "utf8",
    );
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    });
    const exports = {};
    new Function("require", "exports", outputText)((k) => deps[k], exports);
    return exports;
  }
  const device = (deps["./device"] = load("device"));
  device.activate("me");
  const { diagnose } = load("diagnosis");
  return {
    device,
    os,
    state,
    prefs,
    run: (action) => diagnose("me", prefs, action),
  };
}

test("foreground handler is ready before the feed, scoped to current account and respects mute", async () => {
  const { device, state, prefs } = setup();
  const event = { request: { content: { data: { user_id: "me" } } } };
  assert.equal((await state.handler(event)).shouldShowList, true);
  await device.syncDelivery("me", prefs, "granted");
  assert.equal((await state.handler(event)).shouldPlaySound, false);
  await device.syncDelivery("me", { ...prefs, enabled: false }, "granted");
  assert.equal((await state.handler(event)).shouldShowBanner, false);
  device.activate("other");
  assert.equal((await state.handler(event)).shouldShowList, false);
});
test("concurrent startup requests provision the account channel even during the default prompt", async () => {
  const { device, state, prefs } = setup();
  await Promise.all([
    device.permission(plan.defaults, true),
    device.permission(prefs),
  ]);
  assert.deepEqual(state.created, ["days-111", "days-011"]);
});
test("local mode, denied permissions and blocked channels cannot trigger remote tests", async () => {
  const { device, state, run, prefs } = setup();
  state.granted = false;
  assert.match((await run("test")).error, /허용/);
  state.granted = true;
  state.importance = 2;
  assert.match((await run("test")).error, /차단/);
  state.importance = 6;
  await device.selectDelivery("me", false);
  await device.syncDelivery("me", prefs, "granted");
  assert.equal((await run("repair")).local, true);
  assert.deepEqual(state.rpc, [null]);
  assert.deepEqual(state.called, []);
});
test("channel mismatch and token errors prevent send and suppress raw errors", async () => {
  const { state, run } = setup();
  state.channel = "days-111";
  assert.match((await run("test")).error, /채널/);
  state.reject = true;
  const report = await run("test");
  assert.match(report.error, /Expo/);
  assert.doesNotMatch(JSON.stringify(report), /sensitive|private/);
  assert.deepEqual(state.called, ["notifications/check"]);
});
test("repair bypasses cache, receipt refresh never resends or implies tray delivery", async () => {
  const { device, state, run, prefs } = setup();
  await device.syncDelivery("me", prefs, "granted");
  assert.equal((await run("repair")).ready, true);
  assert.equal(state.rpc.length, 2);
  const sent = await run("test");
  assert.equal(sent.pending, true);
  const receipt = await run("receipt");
  assert.match(receipt.receipt, /접수 완료/);
  assert.match(receipt.os, /미수신 확정 불가/);
  assert.doesNotMatch(JSON.stringify(receipt), /private|hidden/);
  device.listen(
    () => assert.fail(),
    () => {},
  );
  const notification = {
    request: {
      content: {
        data: { user_id: "me", test: "remote", probe: "test-123456" },
      },
    },
  };
  state.receive(notification);
  assert.match((await run("check")).os, /앱 수신/);
  state.shown = [notification];
  assert.match((await run("check")).os, /알림창/);
  state.shown = [
    {
      request: {
        content: { title: "DAYS", body: "서버 푸시 테스트 · test-123" },
      },
    },
  ];
  assert.match((await run("check")).os, /알림창/);
  for (const variant of push.variants) {
    state.shown = [
      { request: { content: push.testMessage(variant, "test-123456") } },
    ];
    assert.match((await run("check")).os, /알림창/);
  }
  state.open({ notification });
  state.receive(notification);
  assert.match((await run("check")).os, /눌러/);
  assert.equal(state.called.filter((s) => s.endsWith("/test")).length, 1);
});

test("Android zero/unselected badge must not clear tray, while logout still clears it", async () => {
  const { device, state, prefs } = setup();
  state.shown = [{ id: "keep" }];
  await device.reconcile("me", prefs, [], 0);
  await device.reconcile("me", { ...prefs, badge: false }, [], 4);
  assert.equal(state.shown.length, 1);
  assert.equal(state.badge, undefined);
  await device.reconcile("me", prefs, [], 3);
  assert.equal(state.badge, 3);
  await device.clearDevice();
  assert.equal(state.shown.length, 0);
});

test("a previous login cannot cancel the new session's schedules or set its badge", async () => {
  const { device, os, prefs, state } = setup();
  const cancelled = [];
  os.getAllScheduledNotificationsAsync = async () => {
    device.activate("");
    device.activate("me");
    return [{ identifier: "new", content: {} }];
  };
  os.cancelScheduledNotificationAsync = async (id) => cancelled.push(id);
  await device.reconcile("me", prefs, [], 7);
  assert.deepEqual(cancelled, []);
  assert.equal(state.badge, undefined);
});

test("switch during native scheduling removes only the late request", async () => {
  const { device, os, prefs } = setup();
  const cancelled = [];
  os.SchedulableTriggerInputTypes = { DATE: "date" };
  os.scheduleNotificationAsync = async () => {
    device.activate("other");
    return "late";
  };
  os.cancelScheduledNotificationAsync = async (id) => cancelled.push(id);
  const scheduled_at = new Date(Date.now() + 60000).toISOString();
  await device.reconcile(
    "me",
    prefs,
    [
      { scheduled_at, source: "routine:1" },
      { scheduled_at, source: "event" },
    ],
    0,
  );
  assert.deepEqual(cancelled, ["late"]);
});

test("sign-out and same-user login invalidate a pending token lookup", async () => {
  const { device, os, state, prefs } = setup();
  let cancellations = 0;
  os.cancelAllScheduledNotificationsAsync = async () => {
    cancellations++;
  };
  const issue = os.getExpoPushTokenAsync;
  os.getExpoPushTokenAsync = async (args) => {
    device.activate("");
    device.activate("me");
    return issue(args);
  };
  assert.equal(await device.syncDelivery("me", prefs, "granted"), false);
  assert.equal(cancellations, 0);
  assert.deepEqual(state.rpc, []);
  os.getExpoPushTokenAsync = issue;
  assert.equal(await device.syncDelivery("me", prefs, "granted"), true);
  assert.equal(cancellations, 1);
  assert.equal(state.rpc.length, 1);
});

test("TC_PUSH_013: stale device, expired receipt and failed send cannot imply delivery; repair uses the refreshed token", async () => {
  const { state, os, run } = setup();
  state.receipt = { receipt: "failed", error: "DeviceNotRegistered" };
  assert.equal((await run("test")).pending, true);
  const lost = await run("receipt");
  assert.equal(lost.ready, false);
  assert.equal(lost.receipt, "전송 실패");
  assert.ok(lost.error);
  state.receipt = { error: "expired" };
  assert.ok((await run("receipt")).error);
  assert.equal(state.saved.has("days.probe.me"), false);
  state.channel = "days-111";
  assert.ok((await run("test")).error);
  assert.equal(state.called.filter((p) => p.endsWith("/test")).length, 1);
  state.channel = "days-011";
  state.sendError = "InvalidCredentials";
  const failed = await run("test");
  assert.ok(failed.error);
  assert.equal(failed.ticket, undefined);
  assert.equal(failed.pending, undefined);
  state.sendError = undefined;
  os.getExpoPushTokenAsync = async () => ({ data: "refreshed-mock" });
  assert.equal((await run("repair")).ready, true);
  assert.equal(state.rpc.at(-1), "refreshed-mock");
  assert.equal((await run("test")).pending, true);
  state.receipt = { receipt: "accepted" };
  const updated = await run("receipt");
  assert.match(updated.receipt, /접수 완료/);
  assert.match(updated.os, /미수신 확정 불가/);
  assert.equal(state.called.filter((p) => p.endsWith("/test")).length, 3);
});
