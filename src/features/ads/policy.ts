export type Placement = "home" | "dday" | "my";
export type Entitlement = "checking" | "free" | "removed";
export type Init = "idle" | "initializing" | "ready" | "failed";

export function adSettings(env: {
  app?: string;
  home?: string;
  dday?: string;
  my?: string;
  enabled?: string;
  testMode?: string;
}) {
  const unit = (value?: string) =>
    /^ca-app-pub-\d{16}\/\d{10}$/.test(value ?? "");
  const app = /^ca-app-pub-\d{16}~\d{10}$/.test(env.app ?? "");
  // No production path in Phase 01, including release-mode internal APKs.
  return {
    enabled: env.enabled === "true",
    testMode: true,
    forced: env.testMode !== "true",
    configured: {
      app,
      home: unit(env.home),
      dday: unit(env.dday),
      my: unit(env.my),
    },
  };
}

export function eligible(
  settings: ReturnType<typeof adSettings>,
  supported: boolean,
  entitlement: Entitlement,
  placement: Placement,
) {
  return (
    supported &&
    settings.enabled &&
    settings.configured.app &&
    settings.configured[placement] &&
    entitlement === "free"
  );
}

export function consentAllows(info?: {
  status: string;
  canRequestAds: boolean;
}) {
  return (
    info?.canRequestAds === true &&
    (info.status === "OBTAINED" || info.status === "NOT_REQUIRED")
  );
}

export function sessionAllows(
  authorized: boolean,
  preview: boolean,
  introFinished: boolean,
) {
  return authorized && !preview && introFinished;
}

export function slotDelay(now: number, next: number) {
  return Math.max(500, next - now);
}

export function showDayBanner(
  count: number,
  editing: boolean,
  dragging: boolean,
) {
  return count >= 3 && !editing && !dragging;
}

// Presentation rows only. Keep a stable, full-width slot across grid switches.
export function dayRows<T>(
  cards: readonly T[],
  columns: 1 | 2,
  banner: boolean,
) {
  const rows: (T[] | "banner")[] = [];
  for (let i = 0; i < cards.length;) {
    const count = banner && i === 2 ? 1 : columns;
    rows.push(cards.slice(i, i + count));
    i += count;
    if (banner && i === 3 && cards.length >= 3) rows.push("banner");
  }
  return rows;
}

export function demoUnit(
  placement: Placement,
  ids: { ADAPTIVE_BANNER: string; NATIVE: string },
) {
  return placement === "my" ? ids.NATIVE : ids.ADAPTIVE_BANNER;
}

export function errorCode(error: unknown) {
  const code = (error as { code?: unknown } | null)?.code;
  return (typeof code === "string" || typeof code === "number") &&
    /^[\w/-]{1,60}$/.test(String(code))
    ? String(code)
    : "unknown";
}

export function once<T>(start: () => Promise<T>) {
  let result: Promise<T> | undefined;
  return () => (result ??= Promise.resolve().then(start));
}
