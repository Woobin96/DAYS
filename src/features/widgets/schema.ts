/** Only these display fields cross the Android bridge. Dates use the DAYS time zone. */
type Badge = { id: string; title: string; value: string; date: string };
export type WidgetSnapshotV1 = {
  schema: 1;
  today: string;
  until: string;
  from: string;
  to: string;
  monday: boolean;
  googleError: boolean;
  dates: Record<string, { hero?: string; days: Badge[] }>;
  events: {
    id: string;
    original: string;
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
