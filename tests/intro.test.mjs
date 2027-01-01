import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initial, startupEvent, transition } from "../src/features/intro/machine.ts";
import { frame, geometry, revealMs, exitMs } from "../src/features/intro/motion.ts";
import { observeLaunchTap } from "../src/services/intro/launch.ts";
import { brandColors } from "../src/theme/tokens.ts";

const run = (s, ...events) => events.reduce((state, event) => transition(state, { event }), s);
const prepare = run(initial, "START");
const fade = run(prepare, "RESOURCES_READY");
const gate = run(fade, "FADE_FINISHED");
const exit = run(fade, "READY");

test("Cold start has no minimum reveal, hold or wait for a late image", () => {
  assert.equal(prepare.phase, "PREPARE");
  assert.equal(fade.phase, "SOFT_FADE");
  assert.equal(run(prepare, "READY").phase, "COMPLETED");
  assert.equal(exit.phase, "EXIT");
  assert.equal(run(exit, "EXIT_FINISHED").phase, "COMPLETED");
  assert.equal(run(exit, "FADE_FINISHED", "READY"), exit);
  assert.equal(revealMs, 400);
  assert.equal(exitMs, 150);
});

test("Loading and routing keep the overlay opaque until the destination is ready", () => {
  assert.equal(gate.phase, "READY_GATE");
  for (const startup of ["loading", "routing"]) {
    assert.equal(run(gate, startupEvent(startup, false)), gate);
  }
  assert.equal(run(gate, startupEvent("ready", false)).phase, "EXIT");
  assert.equal(run(gate, startupEvent("ready", true)), gate);
  assert.equal(run(prepare, startupEvent("error", true)).phase, "COMPLETED");
});

test("Old callbacks cannot finish or interrupt a new phase", () => {
  for (const event of ["FADE_FINISHED", "ANIMATION_ERROR", "EXIT_FINISHED"]) {
    assert.equal(transition(exit, { event, runId: fade.runId }), exit);
  }
  assert.equal(run(fade, "EXIT_FINISHED", "START", "RESOURCES_READY"), fade);
  assert.equal(run(gate, "FADE_FINISHED"), gate);
});

test("Warm starts and repeated events do not replay the intro", () => {
  const done = run(exit, "EXIT_FINISHED");
  assert.equal(run(done, "START", "BACKGROUND", "FOREGROUND", "READY", "EXIT_FINISHED"), done);
  const remount = run(initial, "SKIP", "START", "RESOURCES_READY");
  assert.equal(remount.skip, true);
  assert.equal(run(remount, "READY").phase, "COMPLETED");
});

test("Backgrounding interrupts playback and never restarts it on resume", () => {
  for (const state of [prepare, fade, gate]) {
    const paused = run(state, "BACKGROUND");
    assert.equal(paused.phase, "SUSPENDED");
    assert.equal(run(paused, "FADE_FINISHED", "BACKGROUND"), paused);
    assert.equal(run(paused, "FOREGROUND", "RESOURCES_READY").phase, "FALLBACK");
    assert.equal(run(paused, "FOREGROUND", "READY").phase, "COMPLETED");
    assert.equal(run(paused, "READY", "FOREGROUND").phase, "COMPLETED");
  }
  assert.equal(run(exit, "BACKGROUND", "FOREGROUND").phase, "COMPLETED");
});

test("Reduced motion, image errors and animation timeouts never bypass route checks", () => {
  for (const event of ["REDUCE_MOTION", "ANIMATION_ERROR"]) {
    for (const state of [prepare, fade, gate]) {
      const fallback = run(state, event, "RESOURCES_READY", "FADE_FINISHED", "PENDING");
      assert.equal(fallback.phase, "FALLBACK");
      assert.equal(run(fallback, "READY").phase, "COMPLETED");
    }
    assert.equal(run(exit, event).phase, "COMPLETED");
  }
});

test("Initialization errors release the existing recovery UI from every phase", () => {
  for (const state of [prepare, fade, gate, exit, run(fade, "BACKGROUND"), run(prepare, "SKIP")]) {
    assert.equal(run(state, "INIT_ERROR").phase, "COMPLETED");
  }
});

test("Pending deep links cancel a crossfade and wait for resolution exactly once", () => {
  const pending = run(exit, "PENDING", "EXIT_FINISHED", "PENDING");
  assert.equal(pending.phase, "FALLBACK");
  assert.equal(run(pending, "READY", "READY").phase, "COMPLETED");
});

test("Cold and late notification taps skip motion without consuming the response", () => {
  for (const arrived of [true, false]) {
    let state = prepare, notify, cleared = false, removed = false;
    const unsubscribe = observeLaunchTap(() => { state = run(state, "SKIP"); }, {
      addNotificationResponseReceivedListener(fn) {
        notify = fn;
        return { remove: () => { removed = true; } };
      },
      getLastNotificationResponse: () => arrived ? {} : null,
      clearLastNotificationResponse: () => { cleared = true; },
    });
    if (!arrived) {
      state = run(state, "RESOURCES_READY");
      assert.equal(state.phase, "SOFT_FADE");
      notify({});
    }
    assert.equal(state.skip, true);
    assert.equal(run(state, "SKIP", "PENDING", "RESOURCES_READY"), state);
    assert.equal(run(state, "READY").phase, "COMPLETED");
    unsubscribe();
    assert.equal(removed, true);
    assert.equal(cleared, false);
  }
});

test("Unavailable notification APIs do not hold up launch", () => {
  let removed = false;
  const stop = observeLaunchTap(() => assert.fail(), {
    addNotificationResponseReceivedListener: () => ({ remove: () => { removed = true; } }),
    getLastNotificationResponse() { throw Error("unavailable"); },
  });
  stop();
  assert.equal(removed, true);
});

test("Single group eases out from 97% without overshoot or a delayed wordmark", () => {
  assert.deepEqual(frame(-1), { opacity: 0, scale: 0.97 });
  assert.deepEqual(frame(0), { opacity: 0, scale: 0.97 });
  assert.equal(frame(200).opacity, 0.75);
  assert.deepEqual(frame(400), { opacity: 1, scale: 1 });
  assert.deepEqual(frame(6000), frame(400));
  for (let ms = 1; ms <= revealMs; ms++) {
    const a = frame(ms - 1), b = frame(ms);
    assert.ok(a.opacity < b.opacity && b.opacity <= 1);
    assert.ok(a.scale < b.scale && b.scale <= 1);
    assert.equal(b.scale, 0.97 + 0.03 * b.opacity);
  }
});

test("Fold sizes and rotations keep the visible brand centred without resetting time", () => {
  for (const [w, h] of [[280, 650], [720, 840], [1024, 768], [844, 390], [320, 280]]) {
    const g = geometry(w, h);
    assert.ok(g.image <= w && g.groupHeight <= h);
    const symbolTop = (h - g.groupHeight) / 2;
    const symbolBottom = symbolTop + g.image - 2 * g.padding;
    const nameBottom = (h + g.groupHeight) / 2;
    assert.ok(symbolBottom < nameBottom - g.lineHeight);
    assert.ok(Math.abs((symbolTop + nameBottom) / 2 - h / 2) < 1e-8);
  }
});

test("Native splash and overlay use the same dark background in both themes", () => {
  const config = readFileSync("app.config.ts", "utf8");
  assert.match(config, /"expo-splash-screen",\s*\{\s*backgroundColor: "#17181C",\s*image: ".\/assets\/brand\/intro-blank.png"/);
  assert.deepEqual(brandColors, { accent: "#FF9355", midnight: "#17181C", ivory: "#FFF5EB" });
});
