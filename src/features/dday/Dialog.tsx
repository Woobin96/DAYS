import { useDaysToast } from "@/components/DaysToast";
import { AppModal } from "@/components/Motion";
import { useRule } from "../notifications/RuleEditor";
import { useDayDraft } from "./draft";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Platform, View } from "react-native";
import { randomUUID } from "expo-crypto";
import {
  AppHeader,
  AppScreen,
  AppText,
  AppCard,
  AppIconButton,
  AppButton,
  ErrorState,
  Row,
  SectionHeader,
} from "@/components";
import { useTheme } from "@/theme";
import { swatches } from "@/theme/tokens";
import { calculate, timeline, validate } from "@/services/dday/calculate";
import { validDay } from "@/utils/dates";
import type { DayItem } from "@/services/dday/model";
import type { Photo } from "@/services/dday/images";
import { DayCard } from "./Card";
import { useGoogle } from "../google/Store";
import { dayTarget } from "@/services/google/model";
import { useDays } from "./Store";
import { Editor } from "./Editor";

import { useFriends } from "../friends/Store";
function Timeline({ d, today }: { d: DayItem; today: string }) {
  const { colors } = useTheme();
  const marks = timeline(d, today);
  const [past, show] = useState(false);
  return (
    <AppCard>
      {["오늘", "다가오는 기념일", "지난 기념일"].map((group, i) => {
        const list = marks.filter((m) =>
          i === 0
            ? m.date === today
            : i === 1
              ? m.date > today
              : m.date < today,
        );
        if (!list.length) return null;
        if (i === 2) list.reverse();
        return (
          <View key={group} style={{ gap: 10 }}>
            <SectionHeader>{group}</SectionHeader>
            {list.slice(0, i === 2 && !past ? 3 : undefined).map((m) => (
              <Row key={m.date}>
                <View
                  style={{
                    width: 9,
                    height: 9,
                    borderRadius: 5,
                    backgroundColor: i === 0 ? colors.primary : colors.muted,
                  }}
                />
                <AppText
                  style={{
                    flex: 1,
                    color: i === 0 ? colors.primary : colors.text,
                  }}
                >
                  {m.label}
                </AppText>
                <AppText
                  style={{ color: i === 0 ? colors.primary : colors.muted }}
                >
                  {m.date}
                </AppText>
              </Row>
            ))}
            {i === 2 && list.length > 3 && (
              <AppButton
                label={past ? "접기" : "지난 기념일 더 보기"}
                onPress={() => show(!past)}
              />
            )}
          </View>
        );
      })}
    </AppCard>
  );
}

export function DayDialog({ original }: { original: DayItem }) {
  const toast = useDaysToast();
  const { today, open, save, remove, items } = useDays();
  const { react } = useFriends();
  const { current, drafts } = useDayDraft();
  const prior = current?.original === original ? current : undefined;
  const [draft, set] = useState(prior?.draft ?? original);
  const reminder = useRule("dday", draft.id);
  const { state: google } = useGoogle();
  const link = google.dayLinks?.find((l) => l.dday_id === draft.id);
  const destination = dayTarget(google, link);
  const [more, expand] = useState(prior?.more ?? false);
  const [pending, picking] = useState(prior?.pending);
  const [edit, editing] = useState(prior?.edit ?? !original.revision);
  const [custom, numbers] = useState(
    prior?.custom ?? original.milestones.join(", "),
  );
  const [confirm, ask] = useState<"delete" | "discard">();
  const [photo, image] = useState<Photo | undefined>(prior?.photo);
  const [busy, wait] = useState(!!prior?.pending);
  const [error, fail] = useState("");
  const lock = useRef(false);
  useLayoutEffect(() => {
    if (edit)
      drafts.set("dday", {
        original,
        draft,
        edit,
        custom,
        photo,
        pending,
        more,
      });
  }, [drafts, original, draft, edit, custom, photo, pending, more]);
  const copy = !draft.revision && !!original.revision;
  const dirty =
    edit &&
    (!!photo ||
      custom !== original.milestones.join(", ") ||
      JSON.stringify(draft) !== JSON.stringify(original));
  const patch = (p: Partial<DayItem>) => set((d) => ({ ...d, ...p }));
  function close() {
    if (busy || lock.current) return;
    if (confirm) ask(undefined);
    else if (dirty) ask("discard");
    else open(undefined);
  }
  useEffect(() => {
    if (!dirty || Platform.OS !== "web") return;
    const prevent = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, [dirty]);
  // Keep browser Back inside the modal until the draft has been handled.
  const handleBack = useRef(close);
  useEffect(() => {
    handleBack.current = close;
  });
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const anchor = location.href;
    const mark = () =>
      history.pushState(
        { ...history.state, dayDialog: original.id },
        "",
        anchor,
      );
    const back = (event: PopStateEvent) => {
      if (location.href !== anchor) return;
      event.stopImmediatePropagation();
      mark();
      handleBack.current();
    };
    mark();
    window.addEventListener("popstate", back, true);
    return () => {
      window.removeEventListener("popstate", back, true);
      if (location.href === anchor && history.state?.dayDialog === original.id)
        history.back();
    };
  }, [original.id]);
  const milestones = custom.trim()
    ? custom.split(",").map((s) => (/^\d+$/.test(s.trim()) ? Number(s) : NaN))
    : [];
  const value = {
    ...draft,
    title: draft.title.trim(),
    category: draft.category.trim(),
    milestones,
  };
  async function commit(action: Partial<DayItem> = {}, deleting = false) {
    if (lock.current || busy) return;
    const d = { ...value, ...action };
    const problem = validate(d);
    if (!deleting && reminder.error) {
      fail(reminder.error);
      return;
    }
    if (!deleting && problem) {
      fail(problem);
      return;
    }
    lock.current = true;
    wait(true);
    fail("");
    try {
      if (deleting) await remove(original);
      else
        await save(
          d,
          photo,
          copy && d.background_image_path ? d.background_image_path : undefined,
          !edit,
        );
      if (deleting || (await reminder.save(d.id)))
        toast.success(
          deleting
            ? "D-Day가 삭제되었습니다."
            : d.revision
              ? "D-Day가 수정되었습니다."
              : "D-Day가 등록되었습니다.",
        );
      if (!deleting && !original.revision) react("DDAY", d.id);
    } catch (e) {
      toast.error(
        deleting
          ? "D-Day를 삭제하지 못했습니다."
          : "D-Day를 저장하지 못했습니다.",
      );
      react("ERROR");
      const reason = (e as Error).message;
      fail(
        deleting
          ? "삭제에 실패했어요. 다시 시도해 주세요."
          : reason === "upload"
            ? "사진 업로드에 실패했어요. 다시 저장하거나 사진을 제거해 주세요."
            : reason === "stale"
              ? "다른 변경이 있어요. 닫고 다시 확인해 주세요."
              : "저장하지 못했어요. 연결을 확인하고 다시 시도해 주세요.",
      );
    } finally {
      wait(false);
      lock.current = false;
    }
  }
  const card = calculate(
    {
      ...value,
      title: value.title || "디데이 제목",
      category: value.category || "기타",
      target_date: validDay(value.target_date) ? value.target_date : today,
      start_date:
        validDay(value.start_date) && value.start_date < value.target_date
          ? value.start_date
          : null,
      background_color: /^#[a-f0-9]{6}$/i.test(value.background_color)
        ? value.background_color
        : swatches[0],
      milestones: milestones.filter((n) => n > 0 && n <= 100000).slice(0, 50),
    },
    today,
  );
  const status = error ? <ErrorState message={error} /> : null;
  return (
    <AppModal visible animationType="slide" onRequestClose={close}>
      <AppScreen full key={confirm ?? (edit ? "edit" : "detail")}>
        <AppHeader
          title={
            confirm
              ? "확인"
              : edit
                ? copy
                  ? "디데이 복제"
                  : draft.revision
                    ? "디데이 수정"
                    : "디데이 추가"
                : "디데이 상세"
          }
          right={
            <AppIconButton
              icon="x"
              label="닫기"
              onPress={busy ? undefined : close}
            />
          }
        />
        {confirm ? (
          <AppCard>
            <SectionHeader>
              {confirm === "delete"
                ? "이 디데이를 삭제할까요?"
                : "작성한 내용을 버릴까요?"}
            </SectionHeader>
            <AppText>
              {confirm === "delete"
                ? link
                  ? "연결한 Google Calendar 일정과 모든 반복 회차도 삭제됩니다."
                  : "Today와 Calendar에서도 사라집니다."
                : "저장하지 않은 변경 내용이 사라집니다."}
            </AppText>
            {status}
            <AppButton
              label={
                confirm === "delete"
                  ? busy
                    ? link?.event_id
                      ? "Google 삭제 확인 중…"
                      : "삭제 중…"
                    : "삭제 확인"
                  : "작성 취소"
              }
              onPress={
                busy
                  ? undefined
                  : () =>
                      confirm === "delete"
                        ? void commit({}, true)
                        : open(undefined)
              }
            />
            <AppButton
              label="돌아가기"
              onPress={busy ? undefined : () => ask(undefined)}
            />
          </AppCard>
        ) : (
          <>
            <DayCard card={card} preview hero local={photo?.uri} />
            {google.connection && (
              <AppCard>
                <SectionHeader>Google Calendar</SectionHeader>
                <AppText>
                  {google.daySetupError
                    ? "잠시 후 다시 시도해 주세요."
                    : !destination
                      ? "MY에서 쓰기 가능한 기본 캘린더 또는 기존 대상을 선택해 주세요."
                      : edit
                        ? destination.name +
                          "에 제목과 기준일, 매년 반복 설정을 종일 일정으로 저장합니다."
                        : link?.pending
                          ? destination.name + " · 동기화 대기 중"
                          : link?.event_id
                            ? destination.name + " · 마지막 저장 반영됨"
                            : "수정 화면에서 저장하면 " +
                              destination.name +
                              "에 추가됩니다."}
                </AppText>
              </AppCard>
            )}
            {edit ? (
              <View style={{ gap: 16 }} pointerEvents={busy ? "none" : "auto"}>
                <Editor
                  d={draft}
                  patch={patch}
                  custom={custom}
                  numbers={numbers}
                  photo={photo}
                  changePhoto={image}
                  waiting={wait}
                  pending={pending}
                  picking={picking}
                  more={more}
                  expand={expand}
                />
                {reminder.ui}
                {status}
                <AppButton
                  tone="accent"
                  label={busy ? "처리 중…" : "저장"}
                  onPress={busy ? undefined : () => void commit()}
                />
              </View>
            ) : (
              <>
                {status}
                <Row>
                  <View style={{ flex: 1 }}>
                    <AppButton
                      label="수정"
                      onPress={busy ? undefined : () => editing(true)}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppButton
                      tone="quiet"
                      label="복제"
                      onPress={
                        busy
                          ? undefined
                          : () => {
                              patch({
                                id: randomUUID(),
                                revision: 0,
                                is_featured: false,
                                is_pinned: false,
                                sort_order: (items?.length ?? 0) + 1,
                              });
                              editing(true);
                            }
                      }
                    />
                  </View>
                  <AppIconButton
                    icon="trash-2"
                    label="삭제"
                    onPress={busy ? undefined : () => ask("delete")}
                  />
                </Row>
                <AppCard>
                  {(
                    [
                      ["is_featured", "대표 디데이"],
                      ["is_pinned", "상단 고정"],
                      ["show_in_calendar", "Calendar 표시"],
                    ] as const
                  ).map(([k, label]) => (
                    <Row key={k}>
                      <AppText style={{ flex: 1 }}>
                        {label} · {draft[k] ? "켜짐" : "꺼짐"}
                      </AppText>
                      <AppIconButton
                        icon={draft[k] ? "check-circle" : "circle"}
                        label={label + (draft[k] ? " 해제" : " 설정")}
                        onPress={
                          busy
                            ? undefined
                            : () => void commit({ [k]: !draft[k] })
                        }
                      />
                    </Row>
                  ))}
                </AppCard>
                {!!draft.description && (
                  <AppCard>
                    <SectionHeader>메모</SectionHeader>
                    <AppText>{draft.description}</AppText>
                  </AppCard>
                )}
                <Timeline d={draft} today={today} />
              </>
            )}
          </>
        )}
      </AppScreen>
    </AppModal>
  );
}
