export const destinations = {
  today: "Today",
  calendar: "Calendar",
  dday: "D-Day",
  task: "Task",
  my: "MY",
} as const;
export const defaults = {
  start: "today" as keyof typeof destinations,
  monday: true,
  hour12: false,
  days: true,
  tasks: true,
  completed: true,
  haptic: false,
};
export type Settings = typeof defaults;
export function parseSettings(raw: string | null): Settings {
  const value = { ...defaults };
  try {
    const input = JSON.parse(raw ?? "{}");
    if (
      typeof input?.start === "string" &&
      Object.hasOwn(destinations, input.start)
    )
      value.start = input.start;
    for (const k of [
      "monday",
      "hour12",
      "days",
      "tasks",
      "completed",
      "haptic",
    ] as const)
      if (typeof input?.[k] === "boolean") value[k] = input[k];
  } catch {}
  return value;
}
export function formatClock(value: string, hour12: boolean) {
  if (!hour12) return value;
  const h = Number(value.slice(0, 2));
  return (h < 12 ? "오전 " : "오후 ") + (h % 12 || 12) + value.slice(2);
}
export const futureNotifications = {
  event: null,
  dday: null,
  task: null,
  repeat: null,
  defaultMinutes: null,
  quietHours: null,
};
export type CalendarConnection = {
  state: "unavailable" | "disconnected" | "connected" | "error";
  account?: string;
  syncEnabled?: boolean;
  lastSync?: string;
  error?: string;
};
export const connection: CalendarConnection = { state: "unavailable" };
