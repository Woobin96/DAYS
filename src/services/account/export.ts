export const tables = {
  calendars: "name,color,timezone,source_type,read_only",
  event_categories: "name,color,built_in",
  events:
    "title,description,location,all_day,start_at,end_at,start_date,end_date,timezone,color,recurrence_rule,original_day,cutoff,cancelled,reminder_minutes,created_at,updated_at",
  dday_items:
    "title,description,category,target_date,start_date,calculation_type,annual,leap_day_policy,auto_days,milestones,icon,background_color,background_image_path,text_color,image_overlay,zoom,x,y,is_pinned,is_featured,show_in_calendar,sort_order,created_at,updated_at",
  task_lists: "name,icon,color,sort_order",
  task_items:
    "title,description,list_id,priority,start_date,due_date,due_time,timezone,recurrence_rule,cutoff,completed_at,reminder_minutes,show_in_calendar,sort_order,subitems,created_at,updated_at",
  task_occurrences:
    "title,description,list_id,priority,start_date,due_date,due_time,timezone,original_date,cancelled,completed_at,reminder_minutes,show_in_calendar,sort_order,subitems,created_at,updated_at",
  user_consents: "kind,version,decision,recorded_at",
} as const;
export type Table = keyof typeof tables;
export type RecordData = Record<string, unknown>;
export type Archive = Record<string, RecordData[]>;
export const labels: Record<string, string> = {
  googleAccount: "Google Calendar 계정",
  googleCalendars: "연결된 캘린더",
  googleEvents: "Google 일정 사본",
  profile: "사용자 프로필",
  calendars: "캘린더",
  event_categories: "일정 분류",
  events: "일정과 반복 예외",
  dday_items: "디데이",
  task_lists: "할 일 목록",
  task_items: "할 일",
  task_occurrences: "변경한 반복 회차",
  user_consents: "문서 확인 및 동의 이력",
  settings: "환경설정",
};
export function sanitize(table: Table, rows: RecordData[], user: string) {
  return rows.map((row) => {
    if (!user || row.user_id !== user) throw Error("owner");
    const clean: RecordData = { id: row.id };
    for (const key of tables[table].split(",")) {
      const value = row[key];
      if (key === "background_image_path") clean.hasImage = !!value;
      else if (key === "subitems" && Array.isArray(value))
        clean.subitems = value.map(({ title, done }) => ({ title, done }));
      else if (
        key === "recurrence_rule" &&
        value &&
        typeof value === "object"
      ) {
        clean[key] = Object.fromEntries(
          ["kind", "interval", "days", "count", "until"].map((k) => [
            k,
            (value as RecordData)[k],
          ]),
        );
      } else clean[key] = value;
    }
    if (table === "events") {
      clean.calendar_id = row.calendar_id;
      clean.category_id = row.category_id;
      clean.parent_id = row.parent_id;
    }
    return clean;
  });
}
export type Format = "json" | "csv";
function cell(v: unknown) {
  let text =
    v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  // eslint-disable-next-line no-control-regex -- CSV formulas can follow leading C0 controls.
  if (/^[\s\u0000-\u001f]*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(text))
    text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function serialize(data: Archive, format: Format) {
  if (format === "json") return JSON.stringify(data, null, 2);
  const fields = [
    ...new Set(
      Object.values(data).flatMap((rows) =>
        rows.flatMap((r) => Object.keys(r)),
      ),
    ),
  ];
  return (
    "\uFEFF" +
    [
      ["section", ...fields],
      ...Object.entries(data).flatMap(([section, rows]) =>
        rows.map((row) => [section, ...fields.map((k) => row[k])]),
      ),
    ]
      .map((row) => row.map(cell).join(","))
      .join("\r\n")
  );
}
