const steps = {
  PREPARE: ["RESOURCES_READY", "SIDE_VIEW"],
  SIDE_VIEW: ["INITIAL_FRAME_READY", "TURN_AND_BOUNCE"],
  IMPACT: ["IMPACT_FINISHED", "SETTLE"],
  SETTLE: ["SETTLE_FINISHED", "BRAND_REVEAL"],
  BRAND_REVEAL: ["REVEAL_FINISHED", "READY_GATE"],
  EXIT: ["EXIT_FINISHED", "COMPLETED"],
  FALLBACK: ["FALLBACK_READY", "READY_GATE"],
} as const;

export type Phase = keyof typeof steps | "IDLE" | "TURN_AND_BOUNCE" | "READY_GATE" | "SUSPENDED" | "COMPLETED";
export type Event = typeof steps[keyof typeof steps][0]
  | "INTRO_REQUIRED" | "INTRO_NOT_REQUIRED" | "APP_READY" | "ROUTE_RESOLVED" | "ROUTE_PENDING"
  | "APP_INIT_ERROR" | "APP_BACKGROUND" | "APP_FOREGROUND"
  | "ANIMATION_TIMEOUT" | "ANIMATION_ERROR" | "REDUCE_MOTION"
  | "ROTATION_FINISHED" | "BOUNCE_FINISHED" | "CHECK_GATE";

export interface State {
  phase: Phase;
  animationRunId: number;
  rotationFinished: boolean;
  bounceFinished: boolean;
  appReady: boolean;
  initialRouteResolved: boolean;
  initError: boolean;
  exitStarted: boolean;
  staticOnly: boolean;
}

export const initial: State = {
  phase: "IDLE", animationRunId: 0, rotationFinished: false, bounceFinished: false,
  appReady: false, initialRouteResolved: false, initError: false,
  exitStarted: false, staticOnly: false,
};

function enter(s: State, phase: Phase): State {
  return { ...s, phase, animationRunId: s.animationRunId + 1 };
}

// READY_GATE implies animationFinished. Inactive runs can only wait in SUSPENDED.
// The existing loading/error UI is itself a valid destination on startup failure.
function gate(s: State): State {
  if (!s.appReady || !s.initialRouteResolved) return s;
  if (s.initError) return enter({ ...s, initError: false }, "FALLBACK");
  if (s.exitStarted || s.staticOnly) return enter(s, "COMPLETED");
  return enter({ ...s, exitStarted: true }, "EXIT");
}

export function transition(s: State, action: { event: Event; runId?: number }): State {
  const { event, runId } = action;
  const p = s.phase;
  if (p === "COMPLETED" || (runId !== undefined && runId !== s.animationRunId)) return s;
  if (event === "APP_READY" || event === "APP_INIT_ERROR" || event === "ROUTE_PENDING" || event === "ROUTE_RESOLVED") {
    const failed = event === "APP_INIT_ERROR";
    const next = {
      ...s,
      appReady: s.appReady || failed || event === "APP_READY",
      initialRouteResolved: failed || event === "ROUTE_RESOLVED" ||
        (event !== "ROUTE_PENDING" && s.initialRouteResolved),
      initError: s.initError || failed,
    };
    if (p === "EXIT" && !next.initialRouteResolved) return enter(next, "READY_GATE");
    return p === "READY_GATE" ? gate(next) : next;
  }
  if (p === "IDLE") {
    if (event === "INTRO_REQUIRED") return enter(s, "PREPARE");
    if (event === "INTRO_NOT_REQUIRED") return enter(s, "COMPLETED");
    return s;
  }
  if (p === "SUSPENDED") return event === "APP_FOREGROUND" ? enter(s, "READY_GATE") : s;
  if (event === "APP_BACKGROUND") return enter(s, "SUSPENDED");
  if (p === "READY_GATE") return event === "CHECK_GATE" ? gate(s) : s;
  if (event === "ANIMATION_ERROR" || event === "ANIMATION_TIMEOUT" || event === "REDUCE_MOTION")
    return p === "FALLBACK" ? s : enter({ ...s, staticOnly: event !== "REDUCE_MOTION" }, "FALLBACK");
  if (p === "TURN_AND_BOUNCE") {
    if (event !== "ROTATION_FINISHED" && event !== "BOUNCE_FINISHED") return s;
    const next = {
      ...s, rotationFinished: s.rotationFinished || event === "ROTATION_FINISHED",
      bounceFinished: s.bounceFinished || event === "BOUNCE_FINISHED",
    };
    if (!next.rotationFinished || !next.bounceFinished) return next;
    return enter(next, "IMPACT");
  }
  const [expected, target] = steps[p];
  if (expected !== event) return s;
  return enter(s, target);
}
