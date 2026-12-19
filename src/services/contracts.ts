import type {
  AccountData,
  Reminder,
  WidgetConfiguration,
} from "../types/domain";
// Internal destinations only. External payloads must be validated before dispatch.
export type Destination =
  | { screen: "today" | "event/new" | "dday/new" }
  | { screen: "event" | "dday"; id: string }
  | { screen: "task"; id: string; occurrence?: string }
  | { screen: "calendar"; date: string };
export interface LinkHandler {
  openAfterAuthentication(target: Destination): Promise<void>;
}
export interface NotificationService {
  upsert(
    reminder: Reminder,
    occurrenceKey: string,
    channel: "local" | "remote",
  ): Promise<void>;
  cancel(occurrenceKey: string): Promise<void>;
  cancelAll(): Promise<void>;
}
export interface NotificationDevice {
  permission(request: boolean): Promise<"granted" | "denied" | "undetermined">;
  syncToken(): Promise<void>;
  revokeToken(): Promise<void>;
  onOpen(handler: (payload: unknown) => void): () => void;
}
export type RefreshReason =
  | "eventCreated"
  | "eventChanged"
  | "eventDeleted"
  | "ddayChanged"
  | "dayChanged"
  | "zoneChanged"
  | "googleSynced"
  | "taskChanged"
  | "preferencesChanged"
  | "login"
  | "logout";
export type WidgetSnapshot = {
  schema: 1;
  generation: number;
  validUntil: string;
  zone: string;
  entries: ReadonlyArray<{
    localDate: string;
    label?: string;
    displayValue: string;
    target: Destination;
  }>;
};
export interface SnapshotBuilder {
  build(
    data: AccountData,
    config: WidgetConfiguration,
    now: Date,
  ): WidgetSnapshot;
}
export interface WidgetService {
  refresh(reason: RefreshReason): Promise<void>;
  publish(widgetId: string, snapshot: WidgetSnapshot): Promise<void>;
  clearAll(): Promise<void>;
}
