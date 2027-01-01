import test from "node:test";
import assert from "node:assert/strict";
import { initial, transition } from "../src/features/intro/machine.ts";
import { frame, geometry, revealEnd, total } from "../src/features/intro/motion.ts";

const run = (s, ...events) => events.reduce((state, event) => transition(state, { event }), s);
const prepare = run(initial, "INTRO_REQUIRED");
const fade = run(prepare, "RESOURCES_READY");
const gate = run(fade, "REVEAL_FINISHED");

test("FSM-001/004 early startup still visits every animation phase and gate", () => {
  let state = run(initial, "INTRO_REQUIRED", "APP_READY", "ROUTE_RESOLVED");
  for (const [event, expected] of [
    ["RESOURCES_READY", "FADE_IN"],
    ["REVEAL_FINISHED", "READY_GATE"], ["CHECK_GATE", "EXIT"], ["EXIT_FINISHED", "COMPLETED"],
  ]) {
    state = run(state, event);
    assert.equal(state.phase, expected);
  }
  assert.equal(total, 1200);
  assert.equal(run(initial, "INTRO_NOT_REQUIRED", "INTRO_REQUIRED").phase, "COMPLETED");
});

test("FSM-002/003/009 stale and out-of-order fade callbacks cannot dismiss startup", () => {
  assert.equal(run(fade, "RESOURCES_READY", "EXIT_FINISHED", "CHECK_GATE"), fade);
  assert.equal(transition(fade,{event:"REVEAL_FINISHED",runId:prepare.animationRunId}),fade);
  assert.equal(run(gate,"REVEAL_FINISHED"),gate);
});

test("FSM-005/014 app readiness and route resolution are independent", () => {
  assert.equal(gate.phase, "READY_GATE");
  assert.equal(run(gate, "CHECK_GATE", "APP_READY", "ROUTE_PENDING").phase, "READY_GATE");
  assert.equal(run(gate, "ROUTE_RESOLVED").phase, "READY_GATE");
  assert.equal(run(gate, "APP_READY", "ROUTE_RESOLVED").phase, "EXIT");
  assert.equal(run(gate, "ROUTE_RESOLVED", "APP_READY").phase, "EXIT");
});

test("FSM-006/007/010 suspend cancels old completions and resumes at final frame", () => {
  const paused = run(fade, "APP_BACKGROUND", "APP_READY", "ROUTE_RESOLVED", "ANIMATION_TIMEOUT");
  assert.equal(paused.phase, "SUSPENDED");
  const resumed = run(paused, "APP_FOREGROUND", "APP_FOREGROUND");
  assert.equal(resumed.phase, "READY_GATE");
  assert.equal(transition(resumed, {event:"CHECK_GATE", runId:fade.animationRunId}), resumed);
  assert.equal(run(resumed, "CHECK_GATE").phase, "EXIT");
});

test("FSM-011/012/013 animation failure, reduced motion and initialization failures", () => {
  for (const event of ["ANIMATION_TIMEOUT", "REDUCE_MOTION", "ANIMATION_ERROR"]) {
    const fallback = run(prepare, event);
    assert.equal(fallback.phase, "FALLBACK");
    assert.equal(run(fallback, "FALLBACK_READY", "CHECK_GATE").phase, "READY_GATE");
    assert.equal(run(fallback, "FALLBACK_READY", "APP_READY", "ROUTE_RESOLVED").phase,
      "COMPLETED");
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

test("INTRO-002..008 Soft Fade ramps, holds and exits without a flash", () => {
  assert.deepEqual(frame(-1), {logo:0,name:0,overlay:1});
  assert.equal(frame(200).name,0);
  assert.equal(frame(300).logo,0.5);
  assert.equal(frame(480).name,0.5);
  assert.deepEqual(frame(760), {logo:1,name:1,overlay:1});
  assert.deepEqual(frame(revealEnd),frame(760));
  assert.equal(frame(revealEnd+140).overlay,0.5);
  assert.equal(frame(total+1).overlay,0);
  for(let i=1;i<=total;i++){
    const a=frame(i-1),b=frame(i);
    assert.ok(a.logo<=b.logo && a.name<=b.name && b.name<=b.logo);
    assert.ok(a.overlay>=b.overlay);
    if(i<=revealEnd)assert.equal(b.overlay,1);
  }
});

test("FSM-008/017 logo and name remain centred and in bounds after resizing", () => {
  for(const [w,h] of [[280,650],[720,840],[1024,768],[844,390],[320,280]]){
    const g=geometry(w,h);
    assert.ok(g.image<=w && g.image<=h);
    assert.ok(g.nameTop+g.fontSize*1.5<h/2);
  }
});

test("Reduce Motion during wait or suspend skips the exit and respects routing",()=>{
  for (const paused of [gate,run(fade,"APP_BACKGROUND")]){
    const reduced=run(paused,"REDUCE_MOTION","APP_FOREGROUND","APP_READY");
    assert.equal(reduced.phase,"READY_GATE");
    assert.equal(run(reduced,"ROUTE_RESOLVED").phase,"COMPLETED");
  }
});

test("A pending deep link cancels the exit until the route resolves",()=>{
  const exit=run(gate,"ROUTE_RESOLVED","APP_READY");
  const waiting=run(exit,"ROUTE_PENDING","EXIT_FINISHED");
  assert.equal(waiting.phase,"READY_GATE");
  assert.equal(run(waiting,"ROUTE_RESOLVED").phase,"COMPLETED");
});
