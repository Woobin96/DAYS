export type Phase =
  | "IDLE" | "PREPARE" | "SOFT_FADE" | "READY_GATE" | "EXIT" | "COMPLETED"
  | "SUSPENDED" | "FALLBACK";

export type Event =
  | "START" | "RESOURCES_READY" | "FADE_FINISHED" | "EXIT_FINISHED"
  | "READY" | "PENDING" | "INIT_ERROR" | "SKIP"
  | "BACKGROUND" | "FOREGROUND" | "REDUCE_MOTION" | "ANIMATION_ERROR";

export type State = {
  phase: Phase;
  runId: number;
  skip: boolean;
};

export const initial: State = { phase: "IDLE", runId: 0, skip: false };

export type Startup = "loading" | "routing" | "ready" | "error";

export function startupEvent(startup: Startup, redirect: boolean): Event {
  if (startup === "error") return "INIT_ERROR";
  return startup === "ready" && !redirect ? "READY" : "PENDING";
}

function enter(s: State, phase: Phase): State {
  return { ...s, phase, runId: s.runId + 1 };
}

// READY comes from the mounted session gate after Router resolves the initial route.
// It can interrupt preparation or the reveal. Only an already visible group fades out.
export function transition(s: State, action: { event: Event; runId?: number }): State {
  const { event, runId } = action;
  const p = s.phase;
  if (p === "COMPLETED" || (runId !== undefined && runId !== s.runId)) return s;
  switch (event) {
    case "START":
      return p === "IDLE" ? enter(s, "PREPARE") : s;
    case "RESOURCES_READY":
      return p === "PREPARE" ? enter(s, "SOFT_FADE") : s;
    case "FADE_FINISHED":
      return p === "SOFT_FADE" ? enter(s, "READY_GATE") : s;
    case "READY":
      if (p === "EXIT") return s;
      return enter(s, p === "SOFT_FADE" || p === "READY_GATE" ? "EXIT" : "COMPLETED");
    case "PENDING":
      // A redirect during exit must cover the new route again, without a second exit.
      return p === "EXIT" ? enter(s, "FALLBACK") : s;
    case "SKIP":
      if (s.skip) return s;
      return enter({ ...s, skip: true }, p === "EXIT" ? "COMPLETED" : "FALLBACK");
    case "BACKGROUND":
      if (p === "SUSPENDED") return s;
      return enter(s, p === "EXIT" ? "COMPLETED" : "SUSPENDED");
    case "FOREGROUND":
      return p === "SUSPENDED" ? enter(s, "FALLBACK") : s;
    case "REDUCE_MOTION":
    case "ANIMATION_ERROR":
      if (p === "SUSPENDED" || p === "FALLBACK") return s;
      return enter(s, p === "EXIT" ? "COMPLETED" : "FALLBACK");
    case "EXIT_FINISHED":
      return p === "EXIT" ? enter(s, "COMPLETED") : s;
    case "INIT_ERROR":
      return enter(s, "COMPLETED");
  }
}
