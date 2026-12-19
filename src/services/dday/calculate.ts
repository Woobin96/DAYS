import { Temporal } from "@js-temporal/polyfill";
import { validDay, shiftDay } from "../../utils/dates.ts";
import type { DayItem, Milestone, CardData } from "./model";
import type { WidgetSnapshot } from "../contracts";

export function distance(start: string, end: string) {
  return Temporal.PlainDate.from(start).until(Temporal.PlainDate.from(end))
    .days;
}
function yearDate(d: DayItem, year: number) {
  const day = String(year).padStart(4, "0") + d.target_date.slice(4);
  return validDay(day)
    ? day
    : String(year).padStart(4, "0") +
        (d.leap_day_policy === "feb28" ? "-02-28" : "-03-01");
}
export function validate(d: DayItem) {
  if (!d.title.trim() || d.title.length > 80)
    return "제목은 1~80자로 입력해 주세요.";
  if (!d.category.trim() || d.category.length > 24)
    return "카테고리를 입력해 주세요.";
  if (!validDay(d.target_date) || d.target_date < "0001-01-01")
    return "기준 날짜를 YYYY-MM-DD 형식으로 확인해 주세요.";
  if (
    d.start_date !== null &&
    (!validDay(d.start_date) ||
      d.start_date < "0001-01-01" ||
      d.start_date >= d.target_date ||
      d.calculation_type !== "down")
  )
    return "시작일은 목표일보다 앞선 날짜로 입력해 주세요.";
  if (d.description.length > 2000 || d.icon.length > 24)
    return "메모 또는 아이콘 길이를 확인해 주세요.";
  if (!/^#[0-9a-f]{6}$/i.test(d.background_color))
    return "배경색은 # 뒤에 여섯 자리 색상 코드를 입력해 주세요.";
  if (
    !["inclusive", "elapsed", "down"].includes(d.calculation_type) ||
    !["feb28", "mar01"].includes(d.leap_day_policy) ||
    typeof d.annual !== "boolean"
  )
    return "반복 설정을 확인해 주세요.";
  if (
    d.milestones.length > 50 ||
    new Set(d.milestones).size !== d.milestones.length ||
    d.milestones.some((n) => !Number.isInteger(n) || n < 1 || n > 100000)
  )
    return "기념일은 1~100000 사이의 서로 다른 정수로 최대 50개까지 입력해 주세요.";
}
function milestones(d: DayItem, from: string, to: string, neighbors: boolean) {
  const start = d.target_date,
    base = +start.slice(0, 4);
  const index = new Map<string, string[]>();
  function add(date: string, label: string) {
    if (
      date.length !== 10 ||
      date.startsWith("+") ||
      (!neighbors && (date < from || date >= to))
    )
      return;
    const labels = index.get(date) ?? [];
    if (!labels.includes(label)) labels.push(label);
    index.set(date, labels);
  }
  add(start, "기준일");
  if (d.annual) {
    const first = Math.max(base + 1, +from.slice(0, 4) - (neighbors ? 2 : 0));
    const last = Math.min(
      9999,
      Math.max(first, +to.slice(0, 4) + (neighbors ? 2 : 0)),
    );
    for (let y = first; y <= last; y++)
      add(yearDate(d, y), d.category === "생일" ? "생일" : y - base + "주년");
  }
  const offset = d.calculation_type === "inclusive" ? 1 : 0;
  const counts = new Set(d.milestones);
  if (d.auto_days) {
    for (const n of [
      7, 30, 50, 100, 150, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 2000,
      3000,
    ])
      counts.add(n);
    const first = Math.max(
      1,
      Math.floor((distance(start, from) + offset) / 100) - (neighbors ? 4 : 0),
    );
    const last =
      Math.ceil((distance(start, to) + offset) / 100) + (neighbors ? 5 : 0);
    for (let i = first; i <= last; i++) counts.add(i * 100);
  }
  for (const n of counts)
    add(shiftDay(start, n - offset), n.toLocaleString("ko-KR") + "일");
  return Array.from(index, ([date, labels]) => ({
    date,
    label: labels.join(" · "),
  })).sort((a, b) => a.date.localeCompare(b.date));
}
export const timeline = (d: DayItem, today: string) =>
  milestones(d, today, today, true);
export function calendarDays(items: DayItem[], from: string, to: string) {
  const result: Record<string, { item: DayItem; mark: Milestone }[]> = {};
  for (const item of items)
    if (item.show_in_calendar)
      for (const mark of milestones(item, from, to, false)) {
        (result[mark.date] ??= []).push({ item, mark });
      }
  return result;
}
export function calculate(item: DayItem, today: string): CardData {
  const { target_date: start, calculation_type: mode } = item;
  const days = distance(start, today);
  const points = timeline(item, today);
  const current = points.find((m) => m.date === today);
  const next = points.find((m) => m.date > today);
  const previous = points.filter((m) => m.date <= today).at(-1);
  const yearly = item.annual && days > 0 && mode === "down";
  const annualTarget = yearly
    ? points.find((m) => m.date >= today && /(주년|생일)/.test(m.label))?.date
    : undefined;
  const delta = annualTarget ? distance(annualTarget, today) : days;
  const value =
    delta < 0
      ? "D" + delta
      : mode === "inclusive"
        ? (delta + 1).toLocaleString("ko-KR") + "일째"
        : delta === 0 && mode === "down"
          ? "D-Day"
          : "D+" + delta;
  const interval =
    previous && next
      ? [previous.date, next.date]
      : item.start_date
        ? [item.start_date, start]
        : undefined;
  const progress = interval
    ? Math.min(
        1,
        Math.max(
          0,
          distance(interval[0], today) / distance(interval[0], interval[1]),
        ),
      )
    : undefined;
  return {
    item,
    value,
    today: current,
    next,
    progress,
    effective: current?.date ?? next?.date ?? start,
  };
}
export function featured(cards: CardData[], today: string) {
  const ordered = [...cards].sort(
    (a, b) =>
      a.item.sort_order - b.item.sort_order ||
      a.item.id.localeCompare(b.item.id),
  );
  return (
    ordered.find((c) => c.item.is_featured) ??
    ordered.find((c) => c.item.is_pinned) ??
    ordered.find((c) => c.today) ??
    ordered
      .filter((c) => c.effective > today)
      .sort((a, b) => a.effective.localeCompare(b.effective))[0] ??
    ordered.find((c) => c.item.calculation_type !== "down") ??
    null
  );
}
export function selectCards(
  cards: CardData[],
  today: string,
  search: string,
  filter: string,
  order: string,
) {
  const query = search.trim().toLocaleLowerCase();
  return cards
    .filter(({ item: d, effective, today: current }) => {
      if (
        ![d.title, d.description, d.category].some((s) =>
          s.toLocaleLowerCase().includes(query),
        )
      )
        return false;
      switch (filter) {
        case "오늘":
          return !!current;
        case "다가오는":
          return effective > today;
        case "지나간":
          return effective < today && d.calculation_type === "down";
        case "기념일":
          return d.annual || d.auto_days || d.milestones.length > 0;
        case "상단 고정":
          return d.is_pinned;
        default:
          return true;
      }
    })
    .sort((a, b) => {
      const x = a.item,
        y = b.item;
      if (x.is_pinned !== y.is_pinned) return x.is_pinned ? -1 : 1;
      const cmp =
        order === "사용자 지정순"
          ? x.sort_order - y.sort_order
          : order === "이름순"
            ? x.title.localeCompare(y.title, "ko")
            : order === "최근 등록순"
              ? y.created_at.localeCompare(x.created_at)
              : order === "오래된 등록순"
                ? x.created_at.localeCompare(y.created_at)
                : (Math.abs(distance(today, a.effective)) -
                    Math.abs(distance(today, b.effective))) *
                  (order === "먼 날짜순" ? -1 : 1);
      return cmp || x.id.localeCompare(y.id);
    });
}
export function widgetEntry(
  card: CardData,
  showTitle: boolean,
): WidgetSnapshot["entries"][number] {
  return {
    localDate: card.item.target_date,
    label: showTitle ? card.item.title : undefined,
    displayValue: card.value,
    target: { screen: "dday", id: card.item.id },
  };
}
