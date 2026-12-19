import type { Mode } from "../storage/preferences";
export type UserProfile = {
  id: string;
  email: string;
  nickname: string;
  provider: string;
  avatar_url: string | null;
};
export type Accent =
  "primary" | "blue" | "success" | "warning" | "error" | "purple" | "muted";
export type EventCategory = {
  id: string;
  name: string;
  color: Accent;
  builtIn: boolean;
};
type Entity = {
  id: string;
  userId: string;
  revision: number;
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string;
  syncStatus?: "local" | "pending" | "synced" | "error";
};
export type CalendarSource = Entity & {
  readOnly?: boolean;
  externalAccountId?: string;
  externalCalendarId?: string;
  kind: "personal" | "google" | "shared";
  name?: string;
  zone: string;
};
export type CalendarEvent = Entity & {
  categoryId?: string;
  description?: string;
  rule?: string;
  // Exclusive local occurrence boundary after a series split.
  cutoff?: string;
  reminderMinutes?: number;
  linked?: boolean;
  google?: {
    calendar: string;
    series?: string;
    original?: string;
    color: string;
    readOnly: boolean;
    recurrence: string[];
    custom: boolean;
    status?: string;
  };
  externalEventId?: string;
  externalRevision?: string;
  lastSyncedAt?: string;
  sourceId: string;
  location?: string;
  color?: Accent;
  title: string;
  startsAt: string;
  endsAt: string;
  zone: string;
  allDay: boolean;
};
export type DDay = import("../services/dday/model").DayItem;
export type Task = Entity & {
  localDate?: string;
  priority?: "normal" | "high";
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
export type UserPreferences = {
  theme: Mode;
  zone: string;
  locale: string;
  weekStartsOn?: 0 | 1;
};
export type DashboardSummary = {
  featured: import("../services/dday/model").CardData | null;
  events: CalendarEvent[];
  tasks: Task[];
  upcoming: CalendarEvent[];
};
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
