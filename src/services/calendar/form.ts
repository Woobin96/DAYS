import { Temporal } from "@js-temporal/polyfill";
import { fields, wallTime } from "./dates.ts";
import {
  shiftDay,
  validDay,
  localClock,
  weekdayOf,
} from "../../utils/dates.ts";
import type { CalendarEvent, Accent } from "../../types/domain";
export const frequencies = {
  NONE: "반복 안 함",
  DAILY: "매일",
  WORK: "평일마다",
  WEEKLY: "매주",
  MONTHLY: "매월",
  YEARLY: "매년",
};
export type Frequency = keyof typeof frequencies;
export type Ending = "없음" | "날짜" | "횟수";
export function readRule(rule: string | undefined, zone: string) {
  const params = Object.fromEntries(
    (rule ?? "").split(";").map((s) => s.split("=")),
  );
  const { FREQ, COUNT, UNTIL, INTERVAL, BYDAY } = params;
  let until = "";
  if (UNTIL) {
    const d =
      UNTIL.slice(0, 4) + "-" + UNTIL.slice(4, 6) + "-" + UNTIL.slice(6, 8);
    until =
      UNTIL.length === 8
        ? d
        : localClock(
            new Date(
              d +
                "T" +
                UNTIL.slice(9, 11) +
                ":" +
                UNTIL.slice(11, 13) +
                ":" +
                UNTIL.slice(13, 15) +
                "Z",
            ),
            zone,
          ).date;
  }
  return {
    freq: (BYDAY ? "WORK" : FREQ || "NONE") as Frequency,
    interval: INTERVAL || "1",
    ending: (COUNT ? "횟수" : UNTIL ? "날짜" : "없음") as Ending,
    until,
    count: COUNT || "10",
  };
}
const pad = (hour: number) => String(hour).padStart(2, "0") + ":00";
export function draft(
  date: string,
  zone: string,
  hour = 9,
  event?: CalendarEvent,
) {
  const local = event
    ? fields(event)
    : {
        start: date,
        end: hour === 23 ? shiftDay(date, 1) : date,
        from: pad(hour),
        to: pad((hour + 1) % 24),
      };
  return {
    ...local,
    ...readRule(event?.rule, event?.zone ?? zone),
    title: event?.title ?? "",
    zone: event?.zone ?? zone,
    allDay: event?.allDay ?? false,
    categoryId: event ? (event.categoryId ?? "") : "personal",
    color: event?.color as Accent | undefined,
    location: event?.location ?? "",
    description: event?.description ?? "",
    reminder: event?.reminderMinutes?.toString() ?? "",
  };
}
export type Draft = ReturnType<typeof draft>;
export function makeEvent(
  form: Draft,
  id: string,
  userId: string,
): CalendarEvent {
  const {
    title,
    allDay,
    start,
    end,
    from,
    to,
    zone,
    freq,
    interval,
    ending,
    count,
    until,
  } = form;
  if (!title.trim()) throw Error("제목을 입력해 주세요.");
  if (!validDay(start) || !validDay(end))
    throw Error("유효한 날짜를 YYYY-MM-DD 형식으로 입력해 주세요.");
  let startsAt = start,
    endsAt = shiftDay(end, 1);
  if (!allDay) {
    if (![from, to].every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)))
      throw Error("시간을 HH:MM 형식으로 입력해 주세요.");
    try {
      startsAt = wallTime(start, from, zone);
      endsAt = wallTime(end, to, zone);
    } catch {
      throw Error("해당 시간대에 존재하는 시각을 입력해 주세요.");
    }
  }
  if (Date.parse(endsAt) <= Date.parse(startsAt))
    throw Error("종료는 시작보다 늦어야 합니다.");
  let rule: string | undefined;
  if (freq !== "NONE") {
    if (!/^[1-9]\d{0,2}$/.test(interval))
      throw Error("반복 간격은 1~999로 입력해 주세요.");
    if (freq === "WORK" && [0, 6].includes(weekdayOf(start)))
      throw Error("평일 반복은 월요일부터 금요일 사이에 시작해 주세요.");
    rule =
      "FREQ=" +
      (freq === "WORK" ? "WEEKLY" : freq) +
      ";INTERVAL=" +
      interval +
      (freq === "WORK" ? ";BYDAY=MO,TU,WE,TH,FR" : "");
    if (ending === "횟수") {
      if (!/^[1-9]\d{0,3}$/.test(count))
        throw Error("반복 횟수는 1~9999로 입력해 주세요.");
      rule += ";COUNT=" + count;
    }
    if (ending === "날짜") {
      if (!validDay(until) || until < start)
        throw Error("반복 종료일은 시작일 이후 또는 같은 날이어야 합니다.");
      const last = allDay
        ? until
        : Temporal.PlainDate.from(until)
            .add({ days: 1 })
            .toZonedDateTime(zone)
            .subtract({ seconds: 1 })
            .toInstant()
            .toString();
      rule += ";UNTIL=" + last.replace(/[-:]/g, "");
    }
  }
  return {
    id,
    userId,
    sourceId: "local",
    revision: 1,
    title: title.trim(),
    zone,
    allDay,
    startsAt,
    endsAt,
    rule,
    categoryId: form.categoryId || undefined,
    color: form.color,
    description: form.description.trim(),
    location: form.location.trim(),
    reminderMinutes: form.reminder === "" ? undefined : Number(form.reminder),
  };
}
