import type { Mode } from "../storage/preferences";
type Entity = { id: string; revision: number };
export type CalendarSource = Entity & {
  kind: "personal" | "google" | "shared";
  zone: string;
};
export type CalendarEvent = Entity & {
  sourceId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  zone: string;
  allDay: boolean;
};
export type DDay = Entity & {
  title: string;
  localDate: string;
  count: "down" | "inclusive";
};
export type Task = Entity & {
  title: string;
  dueAt?: string;
  completed: boolean;
};
export type Reminder = Entity & {
  target:
    | { kind: "event" | "dday" | "task"; id: string }
    | { kind: "morning" | "evening" };
  offsetMinutes: number;
  repeatRule?: string;
};
export type UserPreferences = { theme: Mode; zone: string; locale: string };
export type NotificationSettings = {
  local: boolean;
  push: boolean;
  quietHours?: [string, string];
};
export type WidgetConfiguration = Entity & {
  kind:
    | "countdown"
    | "anniversary"
    | "today"
    | "month"
    | "week"
    | "upcoming"
    | "checklist"
    | "multiple"
    | "quickAdd";
  showTitles: boolean;
};
export interface AccountData {
  events: CalendarEvent[];
  sources: CalendarSource[];
  ddays: DDay[];
  tasks: Task[];
  reminders: Reminder[];
  preferences: UserPreferences;
  notifications: NotificationSettings;
  widgets: WidgetConfiguration[];
}
