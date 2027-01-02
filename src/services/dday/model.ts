export type DayItem = {
  id: string;
  user_id: string;
  revision: number;
  created_at: string;
  updated_at: string;
  title: string;
  description: string;
  category: string;
  target_date: string;
  start_date: string | null;
  calculation_type: "down" | "elapsed" | "inclusive";
  annual: boolean;
  leap_day_policy: "feb28" | "mar01";
  auto_days: boolean;
  milestones: number[];
  icon: string;
  background_color: string;
  background_image_path: string | null;
  text_color: "auto" | "light" | "dark";
  image_overlay: number;
  zoom: number;
  x: number;
  y: number;
  is_pinned: boolean;
  is_featured: boolean;
  show_in_calendar: boolean;
  sort_order: number;
};
export const categories = [
  "연애",
  "생일",
  "결혼기념일",
  "기념일",
  "가족",
  "친구",
  "여행",
  "시험",
  "입사",
  "퇴사",
  "공부",
  "운동",
  "이벤트",
  "목표",
  "기타",
  "사용자 지정",
];
export const views = { grid: "그리드", list: "목록", large: "큰 카드" };
export type Layout = keyof typeof views;
export const filters = [
  "전체",
  "오늘",
  "다가오는",
  "지나간",
  "기념일",
  "상단 고정",
];
export const orders = [
  "가까운 날짜순",
  "먼 날짜순",
  "최근 등록순",
  "오래된 등록순",
  "이름순",
  "사용자 지정순",
];
export function initialDay(
  id: string,
  user_id: string,
  target_date: string,
  background_color: string,
): DayItem {
  return {
    id,
    user_id,
    target_date,
    background_color,
    revision: 0,
    created_at: "",
    updated_at: "",
    title: "",
    description: "",
    category: "기타",
    start_date: null,
    calculation_type: "down",
    annual: false,
    leap_day_policy: "feb28",
    auto_days: false,
    milestones: [],
    icon: "♡",
    background_image_path: null,
    text_color: "auto",
    image_overlay: 65,
    zoom: 100,
    x: 50,
    y: 50,
    is_pinned: false,
    is_featured: false,
    show_in_calendar: true,
    sort_order: 0,
  };
}
export type Milestone = { date: string; label: string };
export type CardData = {
  item: DayItem;
  value: string;
  next?: Milestone;
  today?: Milestone;
  progress?: number;
  effective: string;
};
export type DayChange = {
  kind: "saved" | "deleted";
  id: string;
  revision: number;
};
