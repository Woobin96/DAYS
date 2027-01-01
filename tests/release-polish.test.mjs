import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { logoSequence } from "../src/features/developer/taps.ts";
import { createToast } from "../src/components/toastState.ts";

test("HOME counts the exact 1500 ms boundary, resets on blur or an expired interval", () => {
  const sequence = logoSequence();
  for (let i = 1; i <= 10; i++) assert.equal(sequence.tap(i * 1500), i);
  sequence.reset();
  assert.equal(sequence.tap(15001), 1);
  assert.equal(sequence.tap(15002), 2);
  assert.equal(sequence.tap(16503), 1);
  assert.equal(logoSequence().tap(16504), 1);
});

test("one toast at a time, dedupe, stale dismissal and account cleanup", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const history = [];
  const { api, mount } = createToast((n) => history.push(n));
  const dispose = mount();
  const a = api.info("A");
  assert.equal(api.info("A"), a);
  assert.equal(history.length, 1);
  t.mock.timers.tick(2179);
  assert.equal(history.at(-1).leaving, false);
  t.mock.timers.tick(1);
  assert.equal(history.at(-1).leaving, true);
  api.success("B");
  api.dismiss(a);
  t.mock.timers.tick(150);
  assert.equal(history.at(-1).message, "B");
  api.error("C");
  t.mock.timers.tick(3179);
  assert.equal(history.at(-1).leaving, false);
  t.mock.timers.tick(1);
  assert.equal(history.at(-1).leaving, true);
  t.mock.timers.tick(150);
  assert.equal(history.at(-1), undefined);
  api.warning("D");
  const size = history.length;
  dispose();
  api.success("Previous account");
  t.mock.timers.tick(9000);
  assert.equal(history.length, size);
});

// Run the real store's save handler with an isolated repository and no network.
function loadFeature(file, mocks, expression) {
  const code = readFileSync(
    new URL("../src/features/" + file + ".tsx", import.meta.url),
    "utf8",
  );
  const { outputText } = ts.transpileModule(code, {
    fileName: "Store.tsx",
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  });
  return Function(
    "require",
    "exports",
    outputText + "\nreturn " + expression,
  )(() => mocks, {});
}

function routine({ write, online = true }) {
  const events = [];
  const noop = () => {};
  const mocks = {
    createContext: noop,
    useEffect: noop,
    useCallback: (f) => f,
    useMemo: (f) => f(),
    useRef: (current) => ({ current }),
    useState: (value) => [value, noop],
    useDaysToast: () =>
      Object.fromEntries(
        ["success", "error", "warning"].map((k) => [
          k,
          (m) => events.push([k, m]),
        ]),
      ),
    useNetworkState: () => ({ isConnected: online }),
    useRouter: noop,
    useTogether: () => ({ user: "test", today: "2027-01-01" }),
    useFriends: () => ({ react: noop }),
    useCalendar: () => ({ preview: false }),
    useSettings: () => ({ pulse: noop }),
    writeRoutine: write,
    readRoutines: async () => [],
    RoutineError: class extends Error {},
    summary: () => ({ rows: [] }),
  };
  const store = loadFeature("routine/Store", mocks, "useStore()");
  return { store, events };
}

test("routine waits for acknowledgement, ignores marks and automatic refresh", async () => {
  const { promise, resolve } = Promise.withResolvers();
  const { store, events } = routine({ write: () => promise });
  const saving = store.save("create");
  assert.deepEqual(events, []);
  assert.equal(await store.save("create"), false);
  resolve();
  assert.equal(await saving, true);
  await store.refresh();
  await store.save("mark");
  await store.save("edit");
  await store.save("delete");
  assert.deepEqual(events, [
    ["success", "루틴이 등록되었습니다."],
    ["success", "루틴이 수정되었습니다."],
    ["success", "루틴이 삭제되었습니다."],
  ]);
});

test("offline and rejected saves never publish success or raw errors", async () => {
  let calls = 0;
  const write = async () => {
    calls++;
    throw Error("private failure detail");
  };
  for (const online of [false, true]) {
    const { store, events } = routine({ write, online });
    assert.equal(await store.save("create"), false);
    assert.equal(calls, Number(online));
    assert.equal(events.length, 1);
    assert.equal(events[0][0], online ? "error" : "warning");
    assert.doesNotMatch(events[0][1], /private/);
  }
});
test("mobile notification settings keep permissions and exclude diagnostics, even with push enabled", async () => {
  const actions = [],
    writes = [],
    noop = () => {};
  let ctx;
  const mockJSX = (type, props) => {
    if (type === "diagnostic") actions.push(props.uid);
    if (props?.label) actions.push(props.label);
    return props;
  };
  const mocks = {
    jsx: mockJSX,
    jsxs: mockJSX,
    Platform: { OS: "android" },
    PushDiagnosis: "diagnostic",
    useState: (v) => [v, noop],
    useEffect: noop,
    createContext: noop,
    useContext: () => ctx,
    useCalendar: () => ({ userId: "owner", preview: false, categories: [] }),
    useNetworkState: () => ({ isConnected: true }),
    useRouter: noop,
    useRoutine: noop,
    useTogether: () => ({}),
    useDays: () => ({ items: [] }),
    useTasks: () => ({}),
    useDaysToast: () => ({
      success: (m) => writes.push(["success", m]),
      error: (m) => writes.push(["error", m]),
    }),
    defaults: {
      starts: "21:00",
      ends: "07:00",
      default_clock: "09:00",
      enabled: true,
    },
    clockOK: () => true,
    supabase: () => ({
      from: () => ({
        upsert: async (v) => ({
          error: v.sound ? null : Error("raw server response"),
        }),
      }),
    }),
  };
  const [useNotices, settings, developer] = loadFeature(
    "notifications/Host",
    mocks,
    "[useNotices,NoticeSettings,DeveloperPushTools]",
  );
  ctx = { ...useNotices(), status: "granted" };
  settings();
  assert.ok(
    actions.includes("기기 설정 열기") && actions.includes("전체 알림"),
  );
  assert.ok(!actions.includes("owner"));
  developer();
  assert.equal(actions.at(-1), "owner");
  await ctx.save({ sound: true });
  await ctx.save({ sound: false });
  assert.deepEqual(
    writes.map(([kind]) => kind),
    ["success", "error"],
  );
  assert.doesNotMatch(writes[1][1], /raw server/);
});
