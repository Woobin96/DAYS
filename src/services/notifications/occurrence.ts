import { Temporal } from "@js-temporal/polyfill";
import { remoteRepository } from "../calendar/repository";
import { expand } from "../calendar/expand";
import { shiftDay } from "../../utils/dates";
import type { EventCategory } from "../../types/domain";

// The calendar's normal date filter omits a series whose first date predates this alert.
export async function resolveOccurrence(
  uid: string,
  source: string,
  day: string,
  categories: EventCategory[],
  zone: string,
) {
  const series = await remoteRepository(uid).range(day, shiftDay(day, 1), zone);
  const master = series.find((x) => x.id === source);
  if (!master || (master.cutoff && day >= master.cutoff)) return;
  const exception = master.exceptions.find((x) => x.day === day);
  if (exception && !exception.value) return;
  const event = { ...(exception?.value || master), exceptions: [] };
  if (master.rule && !exception) {
    if (master.allDay) {
      const duration = Temporal.PlainDate.from(master.startsAt).until(
        Temporal.PlainDate.from(master.endsAt),
      ).days;
      event.startsAt = day;
      event.endsAt = shiftDay(day, duration);
    } else {
      const start = Temporal.Instant.from(master.startsAt);
      const duration =
        Temporal.Instant.from(master.endsAt).epochMilliseconds -
        start.epochMilliseconds;
      const clock = start.toZonedDateTimeISO(master.zone).toPlainTime();
      const instant = Temporal.PlainDate.from(day)
        .toZonedDateTime({ timeZone: master.zone, plainTime: clock })
        .toInstant();
      event.startsAt = instant.toString();
      event.endsAt = instant.add({ milliseconds: duration }).toString();
    }
  }
  const actual = event.allDay
    ? event.startsAt
    : Temporal.Instant.from(event.startsAt)
        .toZonedDateTimeISO(zone)
        .toPlainDate()
        .toString();
  const [row] = expand([event], categories, actual, shiftDay(actual, 1), zone);
  return row && { ...row, master, originalDay: day, override: !!exception };
}
