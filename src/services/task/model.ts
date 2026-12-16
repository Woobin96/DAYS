import type { Accent } from "../../types/domain";
export const priorities = {
  urgent: "긴급",
  high: "높음",
  normal: "보통",
  low: "낮음",
};
export const repetition = {
  none: "반복 없음",
  daily: "매일",
  weekday: "평일",
  weekend: "주말",
  weekly: "매주",
  monthly: "매월",
  yearly: "매년",
  custom: "요일 지정",
};
export const filters = [
  "전체",
  "오늘",
  "예정",
  "마감일 지남",
  "날짜 없음",
  "중요",
  "완료",
];
export const groups = [
  "마감일 지남",
  "오늘",
  "내일",
  "예정",
  "날짜 없음",
  "완료",
];
export const sorts = [
  "마감일 가까운 순",
  "마감일 먼 순",
  "우선순위",
  "최근 등록순",
  "오래된 등록순",
  "제목순",
  "사용자 지정순",
];
export type TaskList = {
  id: string;
  user_id: string;
  name: string;
  icon: string;
  color: Accent;
  sort_order: number;
};
export type Checklist = { id: string; title: string; done: boolean }[];
export type Rule = {
  kind: Exclude<keyof typeof repetition, "none">;
  interval: number;
  days: number[];
  until: string | null;
  count: number | null;
};
export type Fields = {
  title: string;
  description: string;
  list_id: string;
  priority: keyof typeof priorities;
  start_date: string | null;
  due_date: string | null;
  due_time: string | null;
  timezone: string;
  recurrence_rule: Rule | null;
  subitems: Checklist;
  show_in_calendar: boolean;
  sort_order: number;
  completed_at: string | null;
  reminder_minutes: number | null;
};
export type Master = Fields & {
  id: string;
  user_id: string;
  revision: number;
  cutoff: string | null;
  created_at: string;
  exceptions: ExceptionRow[];
};
export type ExceptionRow = Fields & {
  original_date: string;
  cancelled: boolean;
};
export type TaskRow = Fields & {
  key: string;
  master: Master;
  day: string | null;
};
export type Write = {
  id: string;
  revision: number;
  op: "save" | "delete" | "skip" | "truncate" | "override";
  day: string | null;
  data: Fields | null;
};
export type Query = {
  search?: string;
  from: string;
  to: string;
  scope: "all" | "today" | "calendar" | "date";
};
export function blank(
  timezone: string,
  due_date: string | null = null,
): Fields {
  return {
    title: "",
    description: "",
    list_id: "personal",
    priority: "normal",
    start_date: null,
    due_date,
    due_time: null,
    timezone,
    recurrence_rule: null,
    subitems: [],
    show_in_calendar: true,
    sort_order: 0,
    completed_at: null,
    reminder_minutes: null,
  };
}
export function fields(task: Fields): Fields {
  const data = blank(task.timezone);
  for (const key of Object.keys(data) as (keyof Fields)[])
    Object.assign(data, { [key]: task[key] });
  return data;
}
