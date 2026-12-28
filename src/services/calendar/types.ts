import type { CalendarEvent, EventCategory } from "../../types/domain";
export type Scope = "all" | "one" | "future";
export type Exception = { day: string; value: CalendarEvent | null };
export type Series = CalendarEvent & { exceptions: Exception[] };
export type Occurrence = CalendarEvent & {
  master: CalendarEvent;
  shared?: { pair: string; editor: string; anniversary?: boolean };
  originalDay: string;
  categoryName: string;
  sourceName: string;
  override: boolean;
  ordinal?: number;
};
export type Change = {
  id: string;
  revision: number;
  scope: Scope;
  day: string;
  value: CalendarEvent | null;
};
export interface CalendarRepository {
  categories(): Promise<EventCategory[]>;
  category(
    item: EventCategory,
    action: "create" | "color" | "delete",
  ): Promise<void>;
  range(from: string, to: string, zone: string): Promise<Series[]>;
  write(change: Change): Promise<void>;
}
export const defaults: EventCategory[] = [
  { id: "personal", name: "개인", color: "primary", builtIn: true },
  { id: "work", name: "업무", color: "blue", builtIn: true },
  { id: "trip", name: "여행", color: "success", builtIn: true },
  { id: "study", name: "공부", color: "purple", builtIn: true },
  { id: "exercise", name: "운동", color: "warning", builtIn: true },
  { id: "meeting", name: "약속", color: "error", builtIn: true },
  { id: "anniversary", name: "기념일", color: "primary", builtIn: true },
  { id: "other", name: "기타", color: "muted", builtIn: true },
];
