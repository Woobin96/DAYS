import { useRef, useState } from "react";
import { Modal, View } from "react-native";
import { randomUUID } from "expo-crypto";
import {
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
import { fields } from "@/services/calendar/dates";
import type { Scope } from "@/services/calendar/types";
import type { CalendarEvent } from "@/types/domain";
type Step = "detail" | "edit" | "duplicate" | "scope" | "delete";
const labels: Record<Step, string> = {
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
  const { event, date, hour } = selection;
  const { categories, zone, userId, open, write, preview } = useCalendar();
  const { colors } = useTheme();
  const [step, go] = useState<Step>(event ? "detail" : "edit");
  const [scope, choose] = useState<Scope>(event?.master.rule ? "one" : "all");
  const [form, set] = useState(() => draft(date, zone, hour));
  const [id] = useState(randomUUID);
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const lock = useRef(false);
  const close = () => {
    if (!lock.current) open(undefined);
  };
  const patch = (v: Partial<Draft>) => set((old) => ({ ...old, ...v }));
  const repeat = !!event?.master.rule;
  const single = step !== "duplicate" && repeat && scope === "one";
  const duplicate = step === "duplicate";
  function edit(option: Scope, copy = false) {
    if (!event) return;
    choose(option);
    const source = option === "all" && !copy ? event.master : event;
    const v = draft(date, zone, hour, source);
    if (option !== "all" || copy) {
      v.color = event.override ? event.color : event.master.color;
      const rule = readRule(event.master.rule, event.zone);
      if (option === "future" && event.ordinal && rule.ending === "횟수")
        rule.count = String(Number(rule.count) - event.ordinal + 1);
      Object.assign(v, rule);
      if (option === "one" || copy) v.freq = "NONE";
    }
    set(v);
    fail("");
    go(copy ? "duplicate" : "edit");
  }
  async function submit(remove = false) {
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
    lock.current = true;
    wait(true);
    const original = duplicate ? undefined : event?.master;
    try {
      await write({
        id: original?.id ?? id,
        revision: original?.revision ?? 0,
        scope: original ? scope : "all",
        day: event?.originalDay ?? date,
        value,
      });
    } catch (e) {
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
    <Modal visible onRequestClose={close} animationType="slide">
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
            <AppButton
              label="수정"
              onPress={() => (repeat ? go("scope") : edit("all"))}
            />
            <AppButton label="복제" onPress={() => edit("all", true)} />
            <AppButton
              label="삭제"
              onPress={() => {
                choose(repeat ? "one" : "all");
                go("delete");
              }}
            />
          </>
        ) : step === "scope" ? (
          <>
            <AppText>
              이번 및 이후 일정은 새 시리즈로 분리됩니다. 변경 범위 안의 기존
              예외는 초기화됩니다.
            </AppText>
            {(Object.keys(scopes) as Scope[]).map((s) => (
              <AppButton key={s} label={scopes[s]} onPress={() => edit(s)} />
            ))}
          </>
        ) : step === "delete" ? (
          <>
            <SectionHeader>이 일정을 삭제할까요?</SectionHeader>
            {repeat && (
              <>
                <Choices
                  items={scopes}
                  value={scope}
                  select={(s) => choose(s as Scope)}
                />
                <AppText>
                  {scopes[scope]} 및 해당 범위의 변경 기록이 삭제됩니다.
                </AppText>
              </>
            )}
            {!!error && <ErrorState message={error} />}
            <AppButton
              label={busy ? "삭제 중…" : "삭제 확인"}
              onPress={busy ? undefined : () => void submit(true)}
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
              <Row>
                <Field
                  label="시작 날짜"
                  value={form.start}
                  update={(start) => patch({ start })}
                  placeholder="YYYY-MM-DD"
                />
                {!form.allDay && (
                  <Field
                    label="시작 시간"
                    value={form.from}
                    update={(from) => patch({ from })}
                    placeholder="HH:MM"
                  />
                )}
              </Row>
              <Row>
                <Field
                  label="종료 날짜"
                  value={form.end}
                  update={(end) => patch({ end })}
                  placeholder="YYYY-MM-DD"
                />
                {!form.allDay && (
                  <Field
                    label="종료 시간"
                    value={form.to}
                    update={(to) => patch({ to })}
                    placeholder="HH:MM"
                  />
                )}
              </Row>
              <AppText variant="caption" style={{ color: colors.muted }}>
                {form.allDay
                  ? "마지막 날을 포함해 입력하세요."
                  : form.zone + " · YYYY-MM-DD · 24시간제 HH:MM"}
              </AppText>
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
              <Colors value={form.color} select={(color) => patch({ color })} />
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
              {!single && (
                <>
                  <SectionHeader>반복</SectionHeader>
                  <Choices
                    items={frequencies}
                    value={form.freq}
                    select={(freq) => patch({ freq: freq as Draft["freq"] })}
                  />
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
                        <Field
                          label="반복 종료일"
                          value={form.until}
                          update={(until) => patch({ until })}
                          placeholder="YYYY-MM-DD"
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
              <SectionHeader>알림</SectionHeader>
              <Choices
                items={{
                  "": "없음",
                  "0": "시작 시",
                  "10": "10분 전",
                  "60": "1시간 전",
                  "1440": "하루 전",
                }}
                value={form.reminder}
                select={(reminder) => patch({ reminder })}
              />
              <AppText style={{ color: colors.muted }}>
                알림 설정만 저장됩니다. 발송 기능은 준비 중입니다.
              </AppText>
              <AppText>저장 대상 · DAYS 개인 캘린더</AppText>
            </View>
            {!!error && <ErrorState message={error} />}
            <AppButton
              label={busy ? "저장 중…" : "저장"}
              onPress={busy ? undefined : () => void submit()}
            />
          </>
        )}
      </AppScreen>
    </Modal>
  );
}
function Details({ event }: { event: NonNullable<Selection["event"]> }) {
  const { colors } = useTheme();
  const { start, end, from, to } = fields(event);
  const rule = readRule(event.master.rule, event.master.zone);
  return (
    <AppCard>
      <AppText variant="h2">{event.title}</AppText>
      <AppText>
        {event.allDay
          ? start + " ~ " + end + " · 종일"
          : start + " " + from + " ~ " + end + " " + to + " · " + event.zone}
      </AppText>
      <AppText style={{ color: colors[event.color ?? "muted"] }}>
        {event.categoryName} · {accents[event.color ?? "muted"]} ·{" "}
        {event.sourceName}
      </AppText>
      <AppText>
        {frequencies[rule.freq]}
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
      <AppText>장소 · {event.location || "없음"}</AppText>
      <AppText>메모 · {event.description || "없음"}</AppText>
    </AppCard>
  );
}
