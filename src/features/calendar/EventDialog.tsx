import { TogetherError } from "@/services/together/api";
import { useDaysToast } from "@/components/DaysToast";
import { AppModal } from "@/components/Motion";
import { useTogether } from "../together/Store";
import { encode } from "@/services/calendar/repository";
import { formatClock } from "@/services/account/settings";
import { useSettings } from "../account/Settings";
import { DaysDateTimePicker, PickerField } from "@/components/PickerField";
import { adjust } from "@/services/calendar/adjust";
import { changed } from "../notifications/RuleEditor";
import { useGoogle } from "../google/Store";
import { useSession } from "../auth/Session";
import {
  writable,
  occurrence,
  messages,
  reason,
} from "@/services/google/model";
import type { Occurrence } from "@/services/calendar/types";
import { weekdayOf } from "@/utils/dates";
import { useRef, useState, useEffect } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import {
  AppChip,
  AppScreen,
  AppHeader,
  AppText,
  AppButton,
  AppSwitch,
  AppIconButton,
  Row,
  SectionHeader,
  ErrorState,
  AppCard,
} from "@/components";
import { useTheme } from "@/theme";
import { useCalendar, type Selection } from "./Store";
import { Field, Colors, Choices, accents } from "./Inputs";
import {
  draft,
  makeEvent,
  readRule,
  frequencies,
  type Draft,
} from "@/services/calendar/form";
import { fields, wallTime } from "@/services/calendar/dates";
import type { Scope } from "@/services/calendar/types";
import type { CalendarEvent } from "@/types/domain";
type Step = "detail" | "edit" | "duplicate" | "scope" | "delete" | "export";
const labels: Record<Step, string> = {
  export: "Google로 내보내기",
  detail: "일정 상세",
  edit: "일정 수정",
  duplicate: "일정 복제",
  scope: "수정 범위",
  delete: "일정 삭제",
};
const scopes: Record<Scope, string> = {
  one: "이번 일정만",
  future: "이번 및 이후 일정",
  all: "전체 반복 일정",
};
export function EventDialog({ selection }: { selection: Selection }) {
  const toast = useDaysToast();
  const { event, date, hour } = selection;
  const { pair, run } = useTogether();

  const [confirm, ask] = useState(false);
  const { categories, zone, userId, open, write, preview, invalidate } =
    useCalendar();
  const { colors } = useTheme();
  const {
    value: { hour12 },
  } = useSettings();
  const google = useGoogle(),
    { drafts } = useSession();
  const saved = drafts.get("calendarForm") as
    | {
        sharedPair?: string;
        step: Step;
        scope: Scope;
        form: Draft;
        id: string;
        dest: string;
        target?: Occurrence;
        days: string[];
      }
    | undefined;
  const [sharedPair, setSharedPair] = useState(
    saved ? saved.sharedPair : (event?.shared?.pair ?? selection.couple),
  );
  const shared = !!sharedPair;
  const writers = google.state.calendars.filter(writable);
  const destinations = Object.fromEntries(
    writers.map((c) => [c.calendar_id, c.name]),
  );
  const [step, go] = useState<Step>(saved?.step ?? (event ? "detail" : "edit"));
  const [scope, choose] = useState<Scope>(
    saved?.scope ??
      (event?.master.rule || event?.google?.series ? "one" : "all"),
  );
  const [form, set] = useState(
    () => saved?.form ?? draft(date, selection.zone ?? zone, hour),
  );
  const [id] = useState(() => saved?.id ?? randomUUID());
  const [dest, saveTo] = useState(
    () =>
      saved?.dest ??
      (event
        ? (event.google?.calendar ?? "local")
        : pair || shared
          ? "local"
          : (google.state.connection?.default_calendar ?? "local")),
  );
  const [target, aim] = useState<Occurrence | undefined>(
      saved?.target ?? event,
    ),
    [latest, compare] = useState<Occurrence>();
  const [days, setDays] = useState<string[]>(saved?.days ?? []);
  useEffect(() => {
    drafts.set("calendarForm", {
      sharedPair,
      step,
      scope,
      form,
      id,
      dest,
      target,
      days,
    });
  }, [step, scope, form, id, dest, target, days, drafts, sharedPair]);
  const remote = !!event?.google;
  const linked =
    !!event && google.state.links.some((l) => l.local_id === event.master.id);
  const frozen =
    !!event?.shared?.anniversary ||
    (remote &&
      (event?.google?.readOnly ||
        !writers.some((c) => c.calendar_id === event?.sourceId)));
  const googleWrite = !shared && dest !== "local";
  const options = remote ? { one: scopes.one, all: scopes.all } : scopes;
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const lock = useRef(false);
  const close = () => {
    if (!lock.current) open(undefined);
  };
  const manual = useRef(false);
  function patch(v: Partial<Draft>) {
    if (v.end || v.to) manual.current = true;
    ask(false);
    const keep = manual.current;
    set((old) => adjust(old, v, keep));
  }
  const range = {
    start: form.start,
    end: form.end,
    suggestEnd: manual.current
      ? undefined
      : (start: string) => adjust(form, { start }, false).end,
    commit(start: string, end: string, editedEnd: boolean) {
      // Keep the editor's elapsed-duration calculation unless the end was edited.
      if (editedEnd) patch({ start, end });
      else if (start !== form.start) patch({ start });
    },
  };
  function timeError(value: Partial<Draft>) {
    const next = adjust(form, value, manual.current || !!value.to);
    try {
      const start = wallTime(next.start, next.from, next.zone);
      const end = wallTime(next.end, next.to, next.zone);
      return Date.parse(end) <= Date.parse(start)
        ? "종료는 시작보다 늦어야 해요."
        : "";
    } catch {
      return "이 시간대에 존재하지 않는 시각이에요.";
    }
  }
  const repeat = !!(event?.master.rule || event?.google?.series);
  async function detail(remoteId: string) {
    const c = google.state.calendars.find(
      (c) => c.calendar_id === event?.sourceId,
    );
    if (!c) throw Error("permission");
    const result = await google.event({
      action: "detail",
      calendar: c.calendar_id,
      id: remoteId,
    });
    return occurrence(userId, c, result.event);
  }
  async function scopeGoogle(option: Scope, deleting = false) {
    if (!event || lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    compare(undefined);
    try {
      const value =
        option === "all" && event.google?.series
          ? await detail(event.google.series)
          : event;
      if (value.google?.readOnly) throw Error("permission");
      aim(value);
      choose(option);
      if (!deleting) {
        set(draft(date, value.zone, hour, value));
        go("edit");
      }
    } catch (e) {
      fail(messages[reason(e)]);
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  async function handle(e: unknown) {
    const code = reason(e);
    if (code === "conflict" && target?.externalEventId) {
      try {
        compare(await detail(target.externalEventId));
      } catch (err) {
        fail(messages[reason(err)]);
        return;
      }
    }
    fail(messages[code]);
  }
  async function sendLocal() {
    if (!event || lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      await google.event({
        action: "export",
        calendar: dest,
        requestId: event.master.id,
        revision: event.master.revision,
      });
      toast.success("일정이 저장되었습니다.");
      open(undefined);
    } catch (e) {
      toast.error("일정을 저장하지 못했습니다.");
      await handle(e);
    } finally {
      lock.current = false;
      wait(false);
    }
  }

  const single = step !== "duplicate" && repeat && scope === "one";
  const duplicate = step === "duplicate";
  function edit(option: Scope, copy = false) {
    if (!event) return;
    if (remote && !copy) {
      void scopeGoogle(option);
      return;
    }
    if (copy) {
      setSharedPair(undefined);
      saveTo("local");
      aim(undefined);
    }
    choose(option);
    const source = option === "all" && !copy ? event.master : event;
    const v = draft(date, selection.zone ?? zone, hour, source);
    if (option !== "all" || copy) {
      v.color = event.override ? event.color : event.master.color;
      const rule = readRule(event.master.rule, event.zone);
      if (option === "future" && event.ordinal && rule.ending === "횟수")
        rule.count = String(Number(rule.count) - event.ordinal + 1);
      Object.assign(v, rule);
      if (option === "one" || copy) v.freq = "NONE";
    }
    if (copy) v.reminder = "";
    set(v);
    fail("");
    go(copy ? "duplicate" : "edit");
  }
  async function submit(remove = false, confirmed = false) {
    if (lock.current) return;
    fail("");
    let value: CalendarEvent | null = null;
    if (!remove) {
      try {
        value = makeEvent(form, id, userId);
      } catch (e) {
        fail(e instanceof Error ? e.message : "입력값을 확인해 주세요.");
        return;
      }
    }
    const transfer =
      event && !duplicate && !remove && !!event.shared !== shared;
    if (transfer && !confirmed) {
      ask(true);
      return;
    }
    lock.current = true;
    wait(true);
    const original = duplicate ? undefined : event?.master;
    const success = remove
      ? "일정이 삭제되었습니다."
      : shared
        ? "공유 일정이 저장되었습니다."
        : transfer
          ? "일정이 저장되었습니다."
          : event && !duplicate
            ? "일정이 수정되었습니다."
            : "일정이 등록되었습니다.";
    try {
      if (googleWrite) {
        if (!writers.some((c) => c.calendar_id === dest))
          throw Error("permission");
        const editing = remote && !duplicate;
        if (value) {
          if (days.length && form.freq === "WEEKLY") {
            const weekday = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][
              weekdayOf(form.start)
            ];
            if (!days.includes(weekday)) {
              fail("첫 일정의 요일도 선택해 주세요.");
              return;
            }
            value.rule = value.rule?.replace(
              /;INTERVAL=\d+/,
              (m) => m + ";BYDAY=" + days.join(","),
            );
          }
          if (editing && target) {
            const originalForm = draft(date, target.zone, hour, target);
            if (originalForm.description === form.description)
              value.description = target.description;
            if (originalForm.location === form.location)
              value.location = target.location;
            if (originalForm.title === form.title) value.title = target.title;
            if (
              originalForm.start === form.start &&
              originalForm.from === form.from &&
              originalForm.allDay === form.allDay
            )
              value.startsAt = target.startsAt;
            if (
              originalForm.end === form.end &&
              originalForm.to === form.to &&
              originalForm.allDay === form.allDay
            )
              value.endsAt = target.endsAt;
            const sameRule =
              !days.length &&
              (["freq", "interval", "ending", "until", "count"] as const).every(
                (key) => originalForm[key] === form[key],
              ) &&
              originalForm.allDay === form.allDay;
            if (target.google?.custom || single || sameRule)
              value.rule = undefined;
            else if (target.rule && !value.rule) value.rule = "";
          }
        }
        await google.event({
          action: remove ? "delete" : editing ? "patch" : "insert",
          requestId: id,
          calendar: dest,
          id: target?.externalEventId,
          etag: target?.externalRevision,
          value,
        });
        toast.success(success);
        changed.forEach((refresh) => refresh());
        open(undefined);
        return;
      }
      if (shared || (!duplicate && event?.shared)) {
        if (!pair || remote || (sharedPair && sharedPair !== pair.id))
          throw new TogetherError("커플 연결을 확인해 주세요.");
        await run("event", {
          id: original?.id ?? id,
          revision: original?.revision ?? 0,
          scope: original ? scope : "all",
          day: event?.originalDay ?? date,
          value: value ? encode(value) : null,
          transfer: transfer ? (shared ? "share" : "private") : undefined,
        });
        if (transfer) invalidate();
        toast.success(success);
        changed.forEach((refresh) => refresh());
        open(undefined);
        return;
      }
      await write({
        id: original?.id ?? id,
        revision: original?.revision ?? 0,
        scope: original ? scope : "all",
        day: event?.originalDay ?? date,
        value,
      });
      toast.success(success);
      changed.forEach((refresh) => refresh());
    } catch (e) {
      toast.error(
        remove
          ? "일정을 삭제하지 못했습니다."
          : selection.quick
            ? "일정을 등록하지 못했습니다."
            : "일정을 저장하지 못했습니다.",
      );
      if (googleWrite) {
        await handle(e);
        return;
      }
      if (e instanceof Error && (shared || event?.shared)) {
        fail(
          e instanceof TogetherError
            ? e.message
            : "공유 일정과 네트워크 연결을 확인해 주세요.",
        );
        return;
      }
      fail(
        (e as { code?: string })?.code === "P0002"
          ? "다른 변경이 있습니다. 닫고 새로고침한 후 다시 시도해 주세요."
          : "일정을 처리하지 못했습니다. 연결과 저장 상태를 확인해 주세요.",
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  const title = event ? labels[step] : "일정 추가";
  return (
    <AppModal visible onRequestClose={close} animationType="slide">
      <AppScreen full>
        <AppHeader
          title={title}
          right={
            <AppIconButton
              icon="x"
              label="닫기"
              onPress={busy ? undefined : close}
            />
          }
        />
        {preview && (
          <AppText style={{ color: colors.muted }}>
            Preview Mode · 변경은 미리보기 중에만 유지됩니다.
          </AppText>
        )}
        {step === "detail" && event ? (
          <>
            <Details event={event} />
            {remote && (
              <AppText>
                {frozen
                  ? "읽기 전용 일정입니다."
                  : "Google 원본이 변경됩니다. 참석자가 있는 일정은 Google에서 알림을 보낼 수 있습니다."}
              </AppText>
            )}
            {!remote &&
              !event.shared &&
              !!writers.length &&
              (google.state.links.some(
                (l) => l.local_id === event.master.id,
              ) ? (
                <AppText>Google로 내보낸 일정입니다.</AppText>
              ) : (
                <AppButton
                  label="Google로 내보내기"
                  onPress={() => {
                    saveTo(writers[0].calendar_id);
                    go("export");
                  }}
                />
              ))}
            {!frozen && (
              <>
                <AppButton
                  label="수정"
                  onPress={() => (repeat ? go("scope") : edit("all"))}
                />
                {!remote && (
                  <AppButton
                    tone="quiet"
                    label="복제"
                    onPress={() => edit("all", true)}
                  />
                )}
                <AppButton
                  tone="quiet"
                  label="삭제"
                  onPress={() => {
                    if (remote) aim(event);
                    compare(undefined);
                    choose(repeat ? "one" : "all");
                    go("delete");
                  }}
                />
              </>
            )}
          </>
        ) : step === "export" ? (
          <>
            <AppText>
              Google에 사본을 만들고 DAYS 원본을 유지합니다. 이후 두 원본의
              편집은 독립적입니다. 반복 예외나 분할이 있는 일정은 내보낼 수
              없습니다.
            </AppText>
            <Choices items={destinations} value={dest} select={saveTo} />
            <AppButton
              label="내보내기 확인"
              onPress={busy ? undefined : () => void sendLocal()}
            />
          </>
        ) : step === "scope" ? (
          <>
            <AppText>
              {remote
                ? "Google에서 이번 및 이후 일정 분할은 지원하지 않습니다."
                : "이번 및 이후 일정은 새 시리즈로 분리됩니다. 변경 범위 안의 기존 예외는 초기화됩니다."}
            </AppText>
            {(Object.keys(options) as Scope[]).map((s) => (
              <AppButton key={s} label={scopes[s]} onPress={() => edit(s)} />
            ))}
          </>
        ) : step === "delete" ? (
          <>
            <SectionHeader>
              {remote
                ? "Google 원본 일정을 삭제할까요?"
                : event?.shared
                  ? "두 사람의 캘린더에서 삭제할까요?"
                  : "이 일정을 삭제할까요?"}
            </SectionHeader>
            {remote && (
              <AppText>
                참석자가 있다면 Google이 변경 알림을 보낼 수 있습니다. 이번 및
                이후 일정 분할 삭제는 지원하지 않습니다.
              </AppText>
            )}
            {repeat && (
              <>
                <Choices
                  items={options}
                  value={scope}
                  select={(s) =>
                    remote
                      ? void scopeGoogle(s as Scope, true)
                      : choose(s as Scope)
                  }
                />
                <AppText>
                  {scopes[scope]} 및 해당 범위의 변경 기록이 삭제됩니다.
                </AppText>
              </>
            )}

            <AppButton
              tone="danger"
              label={busy ? "삭제 중…" : "삭제 확인"}
              onPress={busy || latest ? undefined : () => void submit(true)}
            />
            <AppButton
              label="취소"
              onPress={
                busy
                  ? undefined
                  : () => {
                      fail("");
                      go("detail");
                    }
              }
            />
          </>
        ) : (
          <>
            <View pointerEvents={busy ? "none" : "auto"} style={{ gap: 16 }}>
              {pair &&
                !remote &&
                (!linked || duplicate) &&
                (!event ||
                  duplicate ||
                  ((!repeat || scope === "all") &&
                    (!event.shared || event.master.userId === userId))) && (
                  <>
                    <SectionHeader>일정 유형</SectionHeader>
                    <Choices
                      items={{ local: "개인 일정", shared: "커플 일정" }}
                      value={shared ? "shared" : "local"}
                      select={(v) => {
                        setSharedPair(v === "shared" ? pair.id : undefined);
                        saveTo("local");
                        ask(false);
                      }}
                    />
                  </>
                )}
              <AppText variant="caption" style={{ color: colors.muted }}>
                {shared
                  ? "두 사람에게 표시됩니다. 각자의 MY 알림 설정을 따릅니다."
                  : "기본 알림 시간은 MY → 알림 설정에서 변경할 수 있습니다."}
              </AppText>
              {!shared && (!event || duplicate) && !!writers.length && (
                <>
                  <SectionHeader>저장 위치</SectionHeader>
                  <Choices
                    items={{ local: "DAYS", ...destinations }}
                    value={dest}
                    select={saveTo}
                  />
                </>
              )}
              {googleWrite && (
                <AppText>
                  Google Calendar ·{" "}
                  {destinations[dest] ?? "접근 권한 확인 필요"}
                </AppText>
              )}
              {repeat && !duplicate && (
                <AppText style={{ color: colors.primary }}>
                  {scopes[scope]} 수정
                </AppText>
              )}
              <Field
                label="제목"
                placeholder="일정 제목"
                value={form.title}
                update={(title) => patch({ title })}
                maxLength={200}
              />
              <Row>
                <AppText variant="large" style={{ flex: 1 }}>
                  종일
                </AppText>
                <AppSwitch
                  accessibilityLabel="종일"
                  value={form.allDay}
                  onValueChange={(allDay) => patch({ allDay })}
                />
              </Row>
              <DaysDateTimePicker
                date={{
                  label: "시작 날짜",
                  value: form.start,
                  zone: form.zone,
                  range: { ...range, side: "start" },
                  update: (start) => patch({ start }),
                }}
                time={
                  form.allDay
                    ? undefined
                    : {
                        label: "시작 시간",
                        value: form.from,
                        zone: form.zone,
                        validate: (from) => timeError({ from }),
                        update: (from) => patch({ from }),
                      }
                }
              />
              <DaysDateTimePicker
                date={{
                  label: "종료 날짜",
                  value: form.end,
                  zone: form.zone,
                  range: { ...range, side: "end" },
                  update: (end) => patch({ end }),
                }}
                time={
                  form.allDay
                    ? undefined
                    : {
                        label: "종료 시간",
                        value: form.to,
                        zone: form.zone,
                        validate: (to) => timeError({ to }),
                        update: (to) => patch({ to }),
                      }
                }
              />
              <AppText variant="caption" style={{ color: colors.muted }}>
                {form.allDay
                  ? "마지막 날을 포함해 선택하세요."
                  : form.zone + (hour12 ? " · 12시간제" : " · 24시간제")}
              </AppText>
              {!googleWrite && !shared && (
                <>
                  <SectionHeader>카테고리</SectionHeader>
                  <Choices
                    items={Object.fromEntries(
                      categories.map((c) => [c.id, c.name]),
                    )}
                    value={form.categoryId}
                    select={(categoryId) => patch({ categoryId })}
                  />
                  <SectionHeader>일정 색상</SectionHeader>
                  <Choices
                    items={{ auto: "카테고리 색상 사용" }}
                    value={form.color ?? "auto"}
                    select={() => patch({ color: undefined })}
                  />
                  <Colors
                    value={form.color}
                    select={(color) => patch({ color })}
                  />
                </>
              )}
              <Field
                label="장소"
                value={form.location}
                update={(location) => patch({ location })}
              />
              <Field
                label="메모"
                value={form.description}
                multiline
                update={(description) => patch({ description })}
              />
              {googleWrite && target?.google?.custom && (
                <AppText>
                  사용자 지정 반복 규칙은 원본 그대로 유지합니다.
                </AppText>
              )}
              {!single && !(googleWrite && target?.google?.custom) && (
                <>
                  <SectionHeader>반복</SectionHeader>
                  <Choices
                    items={frequencies}
                    value={form.freq}
                    select={(freq) => patch({ freq: freq as Draft["freq"] })}
                  />
                  {googleWrite && form.freq === "WEEKLY" && (
                    <>
                      <AppText>반복 요일 · 선택하지 않으면 시작 요일</AppText>
                      <Row style={{ flexWrap: "wrap", gap: 4 }}>
                        {["SU", "MO", "TU", "WE", "TH", "FR", "SA"].map(
                          (key, i) => (
                            <AppChip
                              key={key}
                              label={"일월화수목금토"[i]}
                              selected={days.includes(key)}
                              onPress={() =>
                                setDays(
                                  days.includes(key)
                                    ? days.filter((d) => d !== key)
                                    : [...days, key],
                                )
                              }
                            />
                          ),
                        )}
                      </Row>
                    </>
                  )}
                  {form.freq !== "NONE" && (
                    <>
                      <Field
                        label={
                          "반복 간격 (" +
                          {
                            DAILY: "일",
                            WORK: "주",
                            WEEKLY: "주",
                            MONTHLY: "개월",
                            YEARLY: "년",
                          }[form.freq] +
                          ")"
                        }
                        value={form.interval}
                        update={(interval) => patch({ interval })}
                      />
                      <AppText>
                        없는 날짜와 시각은 건너뜁니다. 반복 종료 조건을
                        선택하세요.
                      </AppText>
                      <Choices
                        items={{
                          없음: "종료 없음",
                          날짜: "날짜 지정",
                          횟수: "횟수 지정",
                        }}
                        value={form.ending}
                        select={(ending) =>
                          patch({ ending: ending as Draft["ending"] })
                        }
                      />
                      {form.ending === "날짜" && (
                        <PickerField
                          zone={form.zone}
                          min={form.start}
                          label="반복 종료일"
                          value={form.until}
                          update={(until) => patch({ until })}
                        />
                      )}
                      {form.ending === "횟수" && (
                        <Field
                          label="반복 횟수"
                          value={form.count}
                          update={(count) => patch({ count })}
                        />
                      )}
                    </>
                  )}
                </>
              )}
            </View>

            {confirm ? (
              <AppCard>
                <AppText>
                  {shared
                    ? "장소와 메모를 포함해 상대방에게 공개하고 개인 일정에서 이동합니다."
                    : "상대방의 캘린더에서 사라지고 나만 볼 수 있습니다."}{" "}
                  기존 개별 알림은 이전되지 않습니다.
                </AppText>
                <AppButton
                  label="전환 확인"
                  onPress={busy ? undefined : () => void submit(false, true)}
                />
                <AppButton label="취소" onPress={() => ask(false)} />
              </AppCard>
            ) : (
              <AppButton
                tone="accent"
                label={busy ? "저장 중…" : "저장"}
                onPress={busy || latest ? undefined : () => void submit()}
              />
            )}
          </>
        )}
        {!!error && <ErrorState message={error} />}
        {latest && (
          <>
            <SectionHeader>Google 최신 내용</SectionHeader>
            <Details event={latest} />
            <AppButton
              label="Google 변경 유지"
              onPress={() => {
                close();
                void google.run();
              }}
            />
            <AppButton
              label={
                step === "delete"
                  ? "최신 기준으로 삭제 다시 확인"
                  : "내 변경을 다시 적용할 준비"
              }
              onPress={() => {
                aim(latest);
                compare(undefined);
                fail(
                  "최신 버전을 기준으로 내용을 확인한 후 다시 제출해 주세요.",
                );
              }}
            />
          </>
        )}
      </AppScreen>
    </AppModal>
  );
}
function Details({ event }: { event: NonNullable<Selection["event"]> }) {
  const { colors } = useTheme();
  const {
    value: { hour12 },
  } = useSettings();
  const { start, end, from, to } = fields(event);
  const rule = readRule(event.master.rule, event.master.zone);
  return (
    <AppCard>
      <AppText style={{ color: colors.primary }}>
        {event.shared
          ? event.shared.anniversary
            ? "커플 기념일 · OUR DAYS에서 관리"
            : "커플 일정 · 마지막 수정 " + event.shared.editor
          : event.google
            ? "Google Calendar 일정"
            : "개인 일정"}
      </AppText>
      <AppText variant="h1">{event.title}</AppText>
      <View style={{ gap: 4 }}>
        <AppText variant="large">
          {start === end ? start : start + " ~ " + end}
        </AppText>
        <AppText style={{ color: colors.textSecondary }}>
          {event.allDay
            ? "종일"
            : formatClock(from, hour12) +
              " – " +
              formatClock(to, hour12) +
              " · " +
              event.zone}
        </AppText>
      </View>
      <View
        style={{
          gap: 12,
          borderTopWidth: 1,
          borderColor: colors.border,
          paddingVertical: 16,
        }}
      >
        {[
          ["장소", event.location],
          ["메모", event.description],
          [
            "알림",
            event.reminderMinutes != null
              ? event.reminderMinutes === 0
                ? "시작할 때"
                : event.reminderMinutes + "분 전"
              : "MY 알림 설정 확인",
          ],
        ].map(([name, value]) => (
          <View key={name} style={{ flexDirection: "row", gap: 12 }}>
            <AppText style={{ color: colors.muted, minWidth: 48 }}>
              {name}
            </AppText>
            <AppText selectable style={{ flex: 1 }}>
              {value || "없음"}
            </AppText>
          </View>
        ))}
      </View>
      <AppText
        style={{
          color: event.google ? colors.text : colors[event.color ?? "muted"],
        }}
      >
        {!event.google &&
          event.categoryName + " · " + accents[event.color ?? "muted"] + " · "}
        {event.sourceName}
      </AppText>
      <AppText>
        {event.google?.series
          ? "Google 반복 일정"
          : event.google?.custom
            ? event.google.recurrence.join(" ")
            : frequencies[rule.freq]}
        {event.master.rule
          ? " · 간격 " +
            rule.interval +
            (rule.until
              ? " · " + rule.until + "까지"
              : rule.ending === "횟수"
                ? " · " + rule.count + "회"
                : "")
          : ""}
        {event.master.cutoff ? " · " + event.master.cutoff + " 전까지" : ""}
      </AppText>
    </AppCard>
  );
}
