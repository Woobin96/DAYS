/** Only these display fields cross the Android bridge. Dates use the DAYS time zone. */
type Badge = { id: string; title: string; value: string; date: string };
export type WidgetSnapshotV1 = {
  schema: 1;
  today: string;
  until: string;
  from: string;
  to: string;
  calendarDays?: { id: string; title: string; date: string; color: string }[];
  friendZone?: string;
  googleError: boolean;
  dates: Record<
    string,
    { hero?: string; celebrating?: boolean; days: Badge[] }
  >;
  events: {
    id: string;
    original: string;
    holiday?: boolean;
    startMs?: number;
    endMs?: number;
    source: string;
    title: string;
    from: string;
    to: string;
    time: string;
    color: string;
  }[];
  tasks: {
    id: string;
    title: string;
    done: boolean;
    due: string | null;
    priority: string;
  }[];
};
