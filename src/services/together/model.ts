import type { Occurrence } from "../calendar/types";
import { expand } from "../calendar/expand";
import { decode, type Row } from "../calendar/repository";
import { milestones } from "./dates";
import { shiftDay } from "../../utils/dates";
import type { FriendId } from "../friends/registry";
export type Person = { id: string; name: string; friend: FriendId | null };
export type Kind = "todo" | "bucket" | "anniversary" | "diary";
export type Entry = {
  id: string;
  kind: Kind;
  title: string;
  note: string;
  author: string;
  assignee: string | null;
  completed_by: string | null;
  completed_at: string | null;
  day: string | null;
  revision: number;
  photo: string | null;
};
export type Pair = {
  id: string;
  nickname: string;
  since: string;
  revision: number;
  notifications: boolean;
  show_dates: boolean;
  entries: Entry[];
  people: Person[];
  events: (Row & { editor: string })[];
};
export function names(pair: Pair, id: string) {
  return pair.people.find((p) => p.id === id)?.name ?? "구성원";
}
export function dates(pair: Pair, from: string, to: string) {
  return [
    ...milestones(pair.since, from, to),
    ...pair.entries
      .filter(
        (e) => e.kind === "anniversary" && e.day && e.day >= from && e.day < to,
      )
      .map((e) => ({ ...e, day: e.day! })),
  ].sort((a, b) => a.day.localeCompare(b.day));
}
export function togetherEvents(
  pair: Pair,
  from: string,
  to: string,
  zone: string,
  calendar = false,
): Occurrence[] {
  const rows = pair.events.flatMap((row) =>
    expand(
      [
        {
          ...decode(row),
          exceptions: row.exceptions.map((x) => ({
            day: x.original_day,
            value: x.cancelled ? null : decode(x),
          })),
        },
      ],
      [],
      from,
      to,
      zone,
    ).map((e) => ({
      ...e,
      sourceName: "OUR DAYS",
      categoryName: "커플 일정",
      color: "primary" as const,
      shared: { pair: pair.id, editor: names(pair, row.editor) },
    })),
  );
  const result: Occurrence[] = [...rows];
  if (calendar && pair.show_dates)
    for (const ann of dates(pair, from, to)) {
      const master = {
        id: "ann-" + ann.id,
        title: ann.title,
        userId: "",
        sourceId: pair.id,
        allDay: true,
        startsAt: ann.day,
        endsAt: shiftDay(ann.day, 1),
        zone: "Asia/Seoul",
        revision: 1,
      };
      result.push({
        ...master,
        master,
        sourceName: "OUR DAYS",
        categoryName: "기념일",
        color: "primary",
        shared: { pair: pair.id, editor: "", anniversary: true },
        originalDay: ann.day,
        override: false,
      });
    }
  return result.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}
