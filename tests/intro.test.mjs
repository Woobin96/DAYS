import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initial, transition } from "../src/features/intro/machine.ts";
import { bounce, duration, frame, geometry } from "../src/features/intro/motion.ts";

const run = (s, ...events) => events.reduce((state, event) => transition(state, { event }), s);
const prepare = run(initial, "INTRO_REQUIRED");
const turn = run(prepare, "RESOURCES_READY", "INITIAL_FRAME_READY");
const landed = run(turn, "ROTATION_FINISHED", "BOUNCE_FINISHED");
const gate = run(landed, "IMPACT_FINISHED", "SETTLE_FINISHED", "REVEAL_FINISHED");
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-8, x + " != " + y);

test("FSM-001/004 early startup still visits every animation phase and gate", () => {
  let state = run(initial, "INTRO_REQUIRED", "APP_READY", "ROUTE_RESOLVED");
  for (const [event, expected] of [
    ["RESOURCES_READY", "SIDE_VIEW"], ["INITIAL_FRAME_READY", "TURN_AND_BOUNCE"],
    ["ROTATION_FINISHED", "TURN_AND_BOUNCE"], ["BOUNCE_FINISHED", "IMPACT"],
    ["IMPACT_FINISHED", "SETTLE"], ["SETTLE_FINISHED", "BRAND_REVEAL"],
    ["REVEAL_FINISHED", "READY_GATE"], ["CHECK_GATE", "EXIT"], ["EXIT_FINISHED", "COMPLETED"],
  ]) {
    state = run(state, event);
    assert.equal(state.phase, expected);
  }
  assert.equal(Object.values(duration).reduce((a,b) => a+b), 3000);
  assert.equal(run(initial, "INTRO_NOT_REQUIRED", "INTRO_REQUIRED").phase, "COMPLETED");
});

test("FSM-002/003/009 either track alone, even repeated, cannot start impact", () => {
  for (const [first, last] of [["ROTATION_FINISHED","BOUNCE_FINISHED"], ["BOUNCE_FINISHED","ROTATION_FINISHED"]]) {
    const partial = run(turn, first, first, "TURN_AND_BOUNCE_FINISHED", "EXIT_FINISHED");
    assert.equal(partial.phase, "TURN_AND_BOUNCE");
    assert.deepEqual(run(partial, last, last), landed);
  }
});

test("FSM-005/014 app readiness and route resolution are independent", () => {
  assert.equal(gate.phase, "READY_GATE");
  assert.equal(run(gate, "CHECK_GATE", "APP_READY", "ROUTE_PENDING").phase, "READY_GATE");
  assert.equal(run(gate, "ROUTE_RESOLVED").phase, "READY_GATE");
  assert.equal(run(gate, "APP_READY", "ROUTE_RESOLVED").phase, "EXIT");
  assert.equal(run(gate, "ROUTE_RESOLVED", "APP_READY").phase, "EXIT");
});

test("FSM-006/007/010 suspend cancels old completions and resumes at final frame", () => {
  const paused = run(turn, "APP_BACKGROUND", "APP_READY", "ROUTE_RESOLVED", "ANIMATION_TIMEOUT");
  assert.equal(paused.phase, "SUSPENDED");
  const resumed = run(paused, "APP_FOREGROUND", "APP_FOREGROUND");
  assert.equal(resumed.phase, "READY_GATE");
  assert.equal(transition(resumed, {event:"CHECK_GATE", runId:turn.animationRunId}), resumed);
  assert.equal(run(resumed, "CHECK_GATE").phase, "EXIT");
});

test("FSM-011/012/013 animation failure, reduced motion and initialization failures", () => {
  for (const event of ["ANIMATION_TIMEOUT", "REDUCE_MOTION", "ANIMATION_ERROR"]) {
    const fallback = run(prepare, event);
    assert.equal(fallback.phase, "FALLBACK");
    assert.equal(run(fallback, "FALLBACK_READY", "CHECK_GATE").phase, "READY_GATE");
    assert.equal(run(fallback, "FALLBACK_READY", "APP_READY", "ROUTE_RESOLVED").phase,
      event === "REDUCE_MOTION" ? "EXIT" : "COMPLETED");
  }
  assert.equal(run(gate, "ANIMATION_TIMEOUT"), gate);
  assert.equal(run(gate, "APP_INIT_ERROR").phase, "FALLBACK");
  assert.equal(run(gate, "APP_INIT_ERROR", "FALLBACK_READY", "CHECK_GATE").phase, "EXIT");
});

test("FSM-016 interrupted or repeated exit completes once", () => {
  const exit = run(gate, "APP_READY", "ROUTE_RESOLVED");
  const done = run(exit, "EXIT_FINISHED");
  assert.equal(run(done, "EXIT_FINISHED", "INTRO_REQUIRED", "APP_BACKGROUND"), done);
  assert.equal(run(exit, "APP_BACKGROUND", "EXIT_FINISHED", "APP_FOREGROUND", "CHECK_GATE").phase, "COMPLETED");
  assert.equal(run(exit, "ANIMATION_TIMEOUT", "FALLBACK_READY", "CHECK_GATE").phase, "COMPLETED");
});

test("INTRO-002..008 rotation, three parabolic arcs, compression, rebound and reveal", () => {
  const g = geometry(390,844);
  const at = ms => frame(ms, Math.max(0, Math.min(1850, ms-300)), g);
  assert.equal(at(0).rotation, 86);
  assert.equal(at(299).visible, false);
  assert.ok(at(300).x - g.radius > 195);
  let prev = at(300);
  for (let t=301; t<=2150; t++) {
    const now = at(t);
    assert.ok(now.x < prev.x && now.rotation < prev.rotation);
    prev = now;
  }
  for (const [start, length, height, remaining] of [[0,650,.85,.55],[650,600,.55,.2],[1250,600,.3,0]]) {
    close(bounce(start+length/2).rise, height);
    close(bounce(start+length/4).rise, .75*height);
    close(bounce(start+length).distance, remaining);
    close(bounce(start+length).rise, 0);
  }
  for (const t of [950,1550,2250]) close(at(t).squash,.12);
  close(at(2250).scale,.98);
  close(at(2330).scale,1.015);
  assert.equal(at(2450).scale,1);
  assert.equal(at(2450).reveal,0);
  assert.equal(at(2800).reveal,1);
  assert.equal(at(3000).opacity,0);
});

test("FSM-008/017 original SVG dot and bounds after resizing", () => {
  const svg = readFileSync("assets/brand/days-symbol.svg", "utf8");
  assert.match(svg,/translate\(60 60\) scale\(1\.38\) translate\(-66 -59\)/);
  assert.match(svg,/cx="86"\s+cy="30"\s+r="7"/);
  for (const [w,h] of [[280,650],[720,840],[1024,768],[844,390],[320,280]]) {
    const g = geometry(w,h);
    const final = frame(2800,1850,g);
    close(final.x,20*1.38*g.size/120);
    close(final.y,-29*1.38*g.size/120);
    close(g.radius,7*1.38*g.size/120);
    assert.ok(frame(625,325,g).y - g.radius > -h/2);
    assert.deepEqual([final.scale, final.rotation, final.squash], [1,0,0]);
  }
});
