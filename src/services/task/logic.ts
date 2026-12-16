import { Temporal } from "@js-temporal/polyfill";
import {
  validDay,
  shiftDay,
  weekdayOf,
  localClock,
} from "../../utils/dates.ts";
import {
  fields,
  priorities,
  groups,
  sorts,
  repetition,
  type Master,
  type Fields,
  type TaskList,
  type TaskRow,
  type Rule,
  type Query,
  type Write,
} from "./model.ts";
import type { WidgetSnapshot } from "../contracts";

const date = Temporal.PlainDate.from;
export function validateTask(v: Fields) {
  if (!v.title.trim() || v.title.length > 160)
    return "제목은 1~160자로 입력해 주세요.";
  if (v.description.length > 3000)
    return "메모를 3,000자 이내로 입력해 주세요.";
  if (
    ![v.start_date, v.due_date].every(
      (s) => s === null || (validDay(s) && s >= "0001-01-01"),
    )
  )
    return "날짜를 YYYY-MM-DD 형식으로 확인해 주세요.";
  if (v.start_date && v.due_date && v.start_date > v.due_date)
    return "마감일이 시작일보다 빠릅니다.";
  if (
    !v.due_date &&
    (v.due_time !== null || v.recurrence_rule || v.reminder_minutes !== null)
  )
    return "시간, 반복, 알림 정보를 설정하려면 마감일을 입력해 주세요.";
  if (v.due_time !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.due_time))
    return "마감 시간을 HH:mm 형식으로 입력해 주세요.";
  if (v.due_time && v.due_date) {
    const wall = Temporal.PlainDateTime.from(v.due_date + "T" + v.due_time);
    if (!wall.toZonedDateTime(v.timezone).toPlainDateTime().equals(wall))
      return "시간대에 존재하지 않는 시각입니다.";
  }
  if (
    v.subitems.length > 100 ||
    v.subitems.some((s) => !s.title.trim() || s.title.length > 160)
  )
    return "하위 할 일은 각 1~160자, 최대 100개까지 입력해 주세요.";
  const r = v.recurrence_rule;
  if (r) {
    if (
      !Object.hasOwn(repetition, r.kind) ||
      !Number.isInteger(r.interval) ||
      r.interval < 1 ||
      r.interval > 999
    )
      return "반복 간격은 1~999 사이의 정수로 입력해 주세요.";
    if (
      r.kind === "custom" &&
      (!r.days.length ||
        r.days.some((n) => !Number.isInteger(n) || n < 0 || n > 6))
    )
      return "반복할 요일을 선택해 주세요.";
    if (
      r.count !== null &&
      (r.until !== null ||
        !Number.isInteger(r.count) ||
        r.count < 1 ||
        r.count > 100000)
    )
      return "반복 횟수는 1~100000 사이의 정수로 입력해 주세요.";
    if (r.until !== null && (!validDay(r.until) || r.until < v.due_date!))
      return "종료일은 첫 마감일 이후여야 합니다.";
    if (r.until && !occurs(v.due_date!, r, r.until, true))
      return "종료일까지 반복할 날짜가 없어요.";
  }
  if (
    !Number.isInteger(v.sort_order) ||
    v.sort_order < 0 ||
    v.sort_order > 999999
  )
    return "사용자 지정 순서를 확인해 주세요.";
  if (
    v.reminder_minutes !== null &&
    (!Number.isInteger(v.reminder_minutes) ||
      v.reminder_minutes < 0 ||
      v.reminder_minutes > 525600)
  )
    return "알림 시점을 분 단위로 확인해 주세요.";
}
function weekdays(r: Rule) {
  return r.kind === "weekday"
    ? [1, 2, 3, 4, 5]
    : r.kind === "weekend"
      ? [0, 6]
      : r.days;
}
// Count from the original anchor even when the query starts years later.
export function occurs(start: string, r: Rule, day: string, anyBefore = false) {
  if (day < start || (r.until && day > r.until)) return false;
  const a = date(start),
    b = date(day),
    step = r.interval;
  let index = 0;
  if (r.kind === "monthly" || r.kind === "yearly") {
    const unit = r.kind === "monthly" ? "months" : "years";
    const elapsed =
      unit === "months"
        ? (b.year - a.year) * 12 + b.month - a.month
        : b.year - a.year;
    if (elapsed % step || !a.add({ [unit]: elapsed }).equals(b))
      return anyBefore;
    index = elapsed / step;
  } else if (r.kind === "daily" || r.kind === "weekly") {
    const days = a.until(b).days;
    const every = step * (r.kind === "weekly" ? 7 : 1);
    if (days % every) return anyBefore;
    index = days / every;
  } else {
    const days = [...new Set(weekdays(r).map((d) => (d + 6) % 7))].sort(
      (x, y) => x - y,
    );
    const first = a.dayOfWeek - 1,
      wd = (weekdayOf(day) + 6) % 7;
    const week = Math.floor((a.until(b).days + first) / 7);
    if (anyBefore)
      return days.some(
        (n) => n - first + (n < first ? step * 7 : 0) <= a.until(b).days,
      );
    if (week % step || !days.includes(wd)) return false;
    index =
      (week / step) * days.length +
      days.indexOf(wd) -
      days.filter((n) => n < first).length;
  }
  return !r.count || index < r.count;
}
function asRow(m: Master, values: Fields, day: string | null): TaskRow {
  return {
    ...fields(values),
    master: m,
    day,
    key: m.id + "/" + (day ?? "single"),
  };
}
export function expandTasks(m: Master, q: Query): TaskRow[] {
  const { from, to, scope } = q;
  const rows: TaskRow[] = [];
  const inside = (day: string) => day >= from && day < to;
  const rule = m.recurrence_rule;
  if (!rule) {
    if (
      scope === "all" ||
      (m.due_date &&
        (inside(m.due_date) ||
          (scope === "today" && !m.completed_at && m.due_date < from)))
    )
      rows.push(asRow(m, m, null));
  } else if (m.due_date) {
    const replaced = new Set(m.exceptions.map((e) => e.original_date));
    const duration = m.start_date
      ? date(m.start_date).until(date(m.due_date)).days
      : null;
    for (
      let d = m.due_date > from ? m.due_date : from;
      d < to && (!m.cutoff || d < m.cutoff);
      d = shiftDay(d, 1)
    ) {
      if (replaced.has(d) || !occurs(m.due_date, rule, d)) continue;
      rows.push(
        asRow(
          m,
          {
            ...m,
            recurrence_rule: null,
            due_date: d,
            start_date: duration === null ? null : shiftDay(d, -duration),
          },
          d,
        ),
      );
    }
  }
  for (const e of m.exceptions) {
    if (
      !e.cancelled &&
      e.due_date &&
      inside(e.due_date) &&
      (!m.cutoff || e.original_date < m.cutoff)
    )
      rows.push(asRow(m, e, e.original_date));
  }
  rows.sort(
    (a, b) =>
      (a.due_date ?? "").localeCompare(b.due_date ?? "") ||
      a.key.localeCompare(b.key),
  );
  return scope === "calendar" ? rows.filter((r) => r.show_in_calendar) : rows;
}
export function overdue(row: Fields, now: Date) {
  if (row.completed_at || !row.due_date) return false;
  if (!row.due_time) return row.due_date < localClock(now, row.timezone).date;
  return (
    Temporal.PlainDateTime.from(
      row.due_date + "T" + row.due_time,
    ).toZonedDateTime(row.timezone).epochMilliseconds < now.getTime()
  );
}
export function group(row: Fields, today: string, now: Date) {
  return groups[
    row.completed_at
      ? 5
      : !row.due_date
        ? 4
        : overdue(row, now)
          ? 0
          : row.due_date === today
            ? 1
            : row.due_date === shiftDay(today, 1)
              ? 2
              : 3
  ];
}
export function progress(rows: Fields[], day: string) {
  const due = rows.filter((r) => r.due_date === day);
  const done = due.filter((r) => r.completed_at).length;
  return {
    done,
    total: due.length,
    percent: due.length ? Math.round((done * 100) / due.length) : 0,
  };
}
export function filterRows(
  rows: TaskRow[],
  today: string,
  now: Date,
  lists: TaskList[],
  search: string,
  filter: string,
  order: string,
  list?: string,
) {
  const query = search.trim().toLocaleLowerCase();
  const names = new Map(lists.map((l) => [l.id, l.name]));
  const rank = Object.keys(priorities);
  const result = rows.filter((r) => {
    if (list && list !== r.list_id) return false;
    if (
      query &&
      ![
        r.title,
        r.description,
        names.get(r.list_id) ?? "",
        ...r.subitems.map((i) => i.title),
      ].some((s) => s.toLocaleLowerCase().includes(query))
    )
      return false;
    if (filter === "완료") return !!r.completed_at;
    if (filter === "오늘") return r.due_date === today;
    if (filter === "중요")
      return ["urgent", "high"].includes(r.priority) && !r.completed_at;
    if (filter === "날짜 없음") return !r.due_date;
    if (filter === "마감일 지남") return overdue(r, now);
    if (filter === "예정")
      return !!r.due_date && r.due_date > today && !r.completed_at;
    return true;
  });
  const due = (r: Fields) => (r.due_date ?? "") + (r.due_time ?? "24:00");
  return result.sort((a, b) => {
    const cmp =
      order === sorts[2]
        ? rank.indexOf(a.priority) - rank.indexOf(b.priority)
        : order === sorts[5]
          ? a.title.localeCompare(b.title, "ko")
          : order === sorts[6]
            ? a.sort_order - b.sort_order
            : order === sorts[3] || order === sorts[4]
              ? a.master.created_at.localeCompare(b.master.created_at) *
                (order === sorts[3] ? -1 : 1)
              : 0;
    return (
      cmp ||
      Number(!a.due_date) - Number(!b.due_date) ||
      due(a).localeCompare(due(b)) * (order === sorts[1] ? -1 : 1) ||
      a.key.localeCompare(b.key)
    );
  });
}
export function change(
  row: TaskRow,
  data: Fields | null,
  op: Write["op"] = row.day ? "override" : "save",
): Write {
  return {
    id: row.master.id,
    revision: row.master.revision,
    op,
    day: row.day,
    data: data ? fields(data) : null,
  };
}
export function applyChange(m: Master, w: Write): Master | null {
  if (w.op === "delete") return null;
  const next = { ...m, revision: m.revision + 1 };
  if (w.op === "truncate")
    return {
      ...next,
      cutoff: m.cutoff && m.cutoff < w.day! ? m.cutoff : w.day,
    };
  if (w.op === "save") return { ...next, ...w.data! };
  return {
    ...next,
    exceptions: [
      ...m.exceptions.filter((e) => e.original_date !== w.day),
      { ...w.data!, original_date: w.day!, cancelled: w.op === "skip" },
    ],
  };
}
export function widgetTask(
  row: TaskRow,
  showTitle = false,
): WidgetSnapshot["entries"][number] | null {
  return row.due_date
    ? {
        localDate: row.due_date,
        displayValue: row.completed_at ? "완료" : "미완료",
        label: showTitle ? row.title : undefined,
        target: {
          screen: "task",
          id: row.master.id,
          occurrence: row.day ?? undefined,
        },
      }
    : null;
}
