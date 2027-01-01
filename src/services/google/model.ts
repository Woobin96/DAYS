import type { CacheEvent } from "../../../supabase/functions/_shared/google";
import type { Occurrence } from "../calendar/types";
import type { CalendarEvent } from "../../types/domain";
export type { CacheEvent };
export type Connection = {
  id: string;
  account: string;
  default_calendar: string | null;
  auto_sync: boolean;
  problem: string | null;
};
export type RemoteCalendar = {
  calendar_id: string;
  name: string;
  color: string;
  is_primary: boolean;
  zone: string;
  role: string;
  selected: boolean;
  last_success: string | null;
  problem: string | null;
  window_start: string | null;
  window_end: string | null;
};
export type EventLink = {
  local_id: string;
  calendar_id: string;
  event_id: string;
};
export type DayLink = {
  dday_id: string;
  calendar_id: string | null;
  event_id: string | null;
  generation: string;
  pending: boolean;
  removing: boolean;
};
export type State = {
  dayLinks?: DayLink[];
  daySetupError?: boolean;
  connection: Connection | null;
  calendars: RemoteCalendar[];
  links: EventLink[];
};
export const empty: State = { connection: null, calendars: [], links: [] };
export const writable = (c: RemoteCalendar) =>
  c.selected && ["writer", "owner"].includes(c.role);
export function dayTarget(state: State, link?: DayLink) {
  const target = link?.calendar_id ?? state.connection?.default_calendar;
  return state.calendars.find(
    (c) => writable(c) && (target ? c.calendar_id === target : c.is_primary),
  );
}
export const editableRule = (rule: string) =>
  /^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;INTERVAL=[1-9]\d{0,2})?(;BYDAY=MO,TU,WE,TH,FR)?(;COUNT=[1-9]\d{0,3}|;UNTIL=\d{8}(T\d{6}Z)?)?$/.test(
    rule,
  );
export function occurrence(
  userId: string,
  c: RemoteCalendar,
  e: CacheEvent,
): Occurrence {
  const recurrence = e.recurrence ?? [];
  const rule =
    recurrence.length === 1 ? recurrence[0].replace(/^RRULE:/, "") : undefined;
  const value: CalendarEvent = {
    userId,
    revision: 1,
    id: JSON.stringify(["google", c.calendar_id, e.id]),
    sourceId: c.calendar_id,
    externalEventId: e.id,
    externalRevision: e.etag,
    updatedAt: e.updated,
    allDay: !!e.start.date,
    startsAt: (e.start.date ?? e.start.dateTime)!,
    endsAt: (e.end.date ?? e.end.dateTime)!,
    zone: e.start.timeZone || c.zone,
    title: e.summary || "(제목 없음)",
    location: e.location,
    description: e.description,
    rule: rule && editableRule(rule) ? rule : undefined,
    color: "blue",
    google: {
      calendar: c.calendar_id,
      series: e.recurringEventId,
      original: e.original,
      color: c.color,
      readOnly: !writable(c) || e.readOnly,
      recurrence,
      status: e.status,
      custom: !!recurrence.length && (!rule || !editableRule(rule)),
    },
  };
  return {
    ...value,
    master: value,
    originalDay: (e.original ?? value.startsAt).slice(0, 10),
    categoryName: "Google",
    sourceName: "Google · " + c.name,
    override: false,
  };
}
export function merge(
  local: Occurrence[],
  remote: Occurrence[],
  links: EventLink[],
) {
  const related = new Set<string>();
  const lookup = new Map(
    links.map((l) => [JSON.stringify([l.calendar_id, l.event_id]), l.local_id]),
  );
  const unique = new Map<string, Occurrence>();
  for (const row of remote) {
    const id = lookup.get(
      JSON.stringify([row.sourceId, row.google?.series ?? row.externalEventId]),
    );
    if (id) related.add(id);
    unique.set(row.id, row);
  }
  return [
    ...local.map((row) =>
      related.has(row.master.id) ? { ...row, linked: true } : row,
    ),
    ...unique.values(),
  ];
}
export function sourceFilter(rows: Occurrence[], filter: string) {
  return rows.filter((row) =>
    filter === "DAYS"
      ? !row.google
      : filter === "Google Calendar"
        ? !!row.google
        : filter === "전체" && !row.linked,
  );
}
export function reason(e: unknown) {
  return e instanceof Error && Object.hasOwn(messages, e.message)
    ? e.message
    : "network";
}
export const messages: Record<string, string> = {
  target:
    "MY → Google Calendar에서 쓰기 가능한 기본 저장 캘린더를 선택하거나 기존 대상의 동기화를 켜 주세요.",
  setup: "지금은 Google Calendar를 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.",
  database: "연결 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
  denied: "캘린더 권한 요청을 취소했거나 거부했습니다.",
  expired: "연결 요청이 만료되었습니다. 다시 연결해 주세요.",
  session: "로그인이 만료됐습니다. 다시 로그인해 주세요.",
  reauth: "Google Calendar 연결을 다시 확인해 주세요.",
  permission: "캘린더 접근 권한이 없습니다. 목록을 새로고침해 주세요.",
  missing: "Google에서 일정이나 캘린더가 삭제되었습니다. 동기화해 주세요.",
  gone: "Google 기록이 만료되거나 삭제되었습니다. 다시 동기화해 주세요.",
  network: "연결에 실패했습니다. 네트워크 연결를 확인해 주세요.",
  upstream: "Google 서비스가 일시적으로 응답하지 않습니다.",
  limit: "Google 요청 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.",
  busy: "다른 기기에서 동기화 중입니다. 잠시 후 다시 시도해 주세요.",
  conflict: "Google 일정이 변경되었습니다. 최신 내용과 비교해 주세요.",
  invalid: "입력값과 연결 설정을 확인해 주세요.",
  large: "조회 결과가 너무 많아 중단했습니다.",
  incomplete: "동기화가 끝나지 않았습니다. 다시 시도해 주세요.",
  different:
    "기존에 연결된 계정을 확인해 주세요. 다른 계정으로 변경하려면 먼저 연결을 해제하세요.",
  linked: "이미 내보낸 일정입니다. 동기화 후 Google에서 확인해 주세요.",
  unsupported:
    "이 반복 방식은 안전하게 변경할 수 없습니다. Google Calendar에서 관리해 주세요.",
  reconcile:
    "Google에는 반영됐지만 저장 상태를 확인하지 못했습니다. 다시 등록하지 말고 동기화해 주세요.",
  revoke: "권한 철회를 확인하지 못했습니다. 연결 해제를 다시 시도해 주세요.",
  outside: "동기화 범위 밖입니다. 지금 동기화로 이 기간을 불러올 수 있어요.",
};
