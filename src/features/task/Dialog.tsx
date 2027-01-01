import { useDaysToast } from "@/components/DaysToast";
import { AppModal } from "@/components/Motion";
import { useRule } from "../notifications/RuleEditor";
import { useLayoutEffect, useState, useRef } from "react";
import { View } from "react-native";
import {
  AppButton,
  AppHeader,
  AppIconButton,
  AppScreen,
  AppText,
  AppCard,
  ErrorState,
  SectionHeader,
  Row,
} from "@/components";
import {
  blank,
  fields,
  priorities,
  repetition,
  type Fields,
  type TaskRow,
  type Checklist,
  type Write,
} from "@/services/task/model";
import { change, validateTask } from "@/services/task/logic";
import { useSession } from "../auth/Session";
import { useTasks, type Panel } from "./Store";
import { Editor, ChecklistRows } from "./Editor";

type Step = "form" | "detail" | "scope" | "delete" | "complete";
type Draft = { data: Fields; series: boolean };
export function TaskDialog({
  panel,
}: {
  panel: Exclude<Panel, { kind: "lists" }>;
}) {
  const { open, create, zone, lists, write, toggle, pending } = useTasks();
  const { drafts } = useSession();
  const prior = drafts.get("taskForm") as Draft | undefined;
  const fresh = panel.kind === "new";
  const toast = useDaysToast();
  const [row, setRow] = useState<TaskRow | undefined>(
    fresh ? undefined : panel.row,
  );
  const [step, go] = useState<Step>(
    prior || fresh
      ? "form"
      : panel.kind === "edit"
        ? panel.row.day
          ? "scope"
          : "form"
        : panel.kind,
  );
  const [series, all] = useState(prior?.series ?? false);
  const [data, set] = useState<Fields>(
    () =>
      prior?.data ??
      (fresh
        ? { ...blank(zone, panel.date), list_id: panel.list ?? "personal" }
        : fields(panel.row)),
  );
  const reminder = useRule(
    "task",
    panel.kind === "new" ? panel.id : panel.row.master.id,
    "",
    data.reminder_minutes,
  );
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const lock = useRef(false);
  const changeStep = (next: Step) => {
    go(next);
    fail("");
  };
  const close = () => {
    if (!lock.current) open();
  };
  const patch = (v: Partial<Fields>) => set((d) => ({ ...d, ...v }));
  useLayoutEffect(() => {
    if (step === "form") {
      drafts.set("taskPanel", panel);
      drafts.set("taskForm", { data, series });
    }
  }, [data, series, step, panel, drafts]);
  async function run(operation: () => Promise<void>) {
    if (lock.current || pending) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      await operation();
    } catch (e) {
      toast.error("할 일 변경을 저장하지 못했습니다.");
      fail(
        (e as Error).message === "stale"
          ? "다른 변경이 있어요. 닫고 최신 내용을 확인해 주세요."
          : "저장하지 못했어요. 연결을 확인하고 다시 시도해 주세요.",
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  function save(again = false) {
    const value = {
      ...data,
      title: data.title.trim(),
      subitems: data.subitems.map((s) => ({ ...s, title: s.title.trim() })),
    };
    const issue = reminder.error || validateTask(value);
    if (issue) {
      fail(issue);
      return;
    }
    if (row?.day && !series && !value.due_date) {
      fail("이번 회차의 마감일을 선택해 주세요.");
      return;
    }
    const request: Write = fresh
      ? { op: "save", id: panel.id, revision: 0, day: null, data: value }
      : change(row!, value, series || !row?.day ? "save" : "override");
    void run(async () => {
      await write(request);
      if (await reminder.save(request.id))
        toast.success(
          fresh ? "할 일이 등록되었습니다." : "할 일이 수정되었습니다.",
        );
      if (again) create(value.due_date, value.list_id);
      else open();
    });
  }
  function edit(whole: boolean) {
    all(whole);
    set(fields(whole ? row!.master : row!));
    changeStep("form");
  }
  function remove(op: "skip" | "truncate" | "delete") {
    void run(async () => {
      await write(change(row!, op === "skip" ? row! : null, op));
      toast.success("할 일이 삭제되었습니다.");
      open();
    });
  }
  function subitems(next: Checklist) {
    if (!row) return;
    void run(async () => {
      const updated = { ...row, subitems: next };
      await write(change(row, updated));
      const master = {
        ...row.master,
        revision: row.master.revision + 1,
        ...(!row.day ? { subitems: next } : {}),
      };
      setRow({ ...updated, master });
      set(fields(updated));
    });
  }
  function finish(batch?: boolean) {
    if (
      batch === undefined &&
      row &&
      !row.completed_at &&
      row.subitems.some((s) => !s.done)
    ) {
      changeStep("complete");
      return;
    }
    void run(() => toggle(row!, batch));
  }
  const title =
    step === "delete"
      ? "할 일 삭제"
      : step === "complete"
        ? "할 일 완료"
        : step === "detail"
          ? "할 일 상세"
          : fresh
            ? "할 일 추가"
            : series
              ? "전체 반복 수정"
              : "할 일 수정";
  const repeat = row?.master.recurrence_rule;
  return (
    <AppModal animationType="slide" onRequestClose={close}>
      <AppScreen full key={step}>
        <AppHeader
          title={title}
          right={<AppIconButton icon="x" label="닫기" onPress={close} />}
        />
        <View style={{ gap: 18 }} pointerEvents={busy ? "none" : "auto"}>
          {step === "form" ? (
            <>
              <Editor
                d={data}
                patch={patch}
                quick={fresh}
                one={!!row?.day && !series}
              />
              {reminder.ui}
              {!!error && <ErrorState message={error} />}
              <AppButton
                tone="accent"
                label={busy ? "저장 중…" : "저장"}
                onPress={busy ? undefined : () => save()}
              />
              {fresh && (
                <AppButton
                  tone="quiet"
                  label="저장하고 계속 추가"
                  onPress={busy ? undefined : () => save(true)}
                />
              )}
            </>
          ) : (
            row && (
              <>
                <AppText variant="h2">{row.title}</AppText>
                {!!error && <ErrorState message={error} />}
                {step === "scope" ? (
                  <>
                    <AppButton
                      label="이번 할 일만 수정"
                      onPress={() => edit(false)}
                    />
                    <AppButton
                      label="전체 반복 수정"
                      onPress={() => edit(true)}
                    />
                  </>
                ) : step === "delete" ? (
                  <>
                    <SectionHeader>삭제할 범위를 확인하세요.</SectionHeader>
                    {!!row.day && (
                      <AppButton
                        label="이번 할 일만 삭제"
                        onPress={() => remove("skip")}
                      />
                    )}
                    {!!row.day && !!repeat && (
                      <AppButton
                        label="이번 및 이후 할 일 삭제"
                        onPress={() => remove("truncate")}
                      />
                    )}
                    <AppButton
                      label={
                        row.day || repeat ? "전체 반복 할 일 삭제" : "삭제 확인"
                      }
                      onPress={() => remove("delete")}
                    />
                    <AppButton
                      label="취소"
                      onPress={() => changeStep("detail")}
                    />
                  </>
                ) : step === "complete" ? (
                  <>
                    <SectionHeader>남은 하위 할 일도 완료할까요?</SectionHeader>
                    <AppButton label="모두 완료" onPress={() => finish(true)} />
                    <AppButton
                      label="상위 할 일만 완료"
                      onPress={() => finish(false)}
                    />
                    <AppButton label="취소" onPress={close} />
                  </>
                ) : (
                  <>
                    <AppCard>
                      <AppText>
                        {lists.find((l) => l.id === row.list_id)?.name} ·
                        우선순위 {priorities[row.priority]}
                      </AppText>
                      {!!row.start_date && (
                        <AppText>시작일 {row.start_date}</AppText>
                      )}
                      <AppText>
                        마감 {row.due_date ?? "날짜 없음"} {row.due_time}
                      </AppText>
                      {!!repeat && (
                        <AppText>
                          반복 · {repetition[repeat.kind]} · 간격{" "}
                          {repeat.interval}
                          {repeat.until
                            ? " · " + repeat.until + "까지"
                            : repeat.count
                              ? " · " + repeat.count + "회"
                              : ""}
                        </AppText>
                      )}
                      {!!row.day && <AppText>원래 발생일 {row.day}</AppText>}
                      <AppText>
                        Calendar{" "}
                        {row.show_in_calendar && row.due_date ? "표시" : "숨김"}
                      </AppText>
                      {!!row.description && (
                        <AppText>{row.description}</AppText>
                      )}
                    </AppCard>
                    {!!row.subitems.length && (
                      <ChecklistRows
                        items={row.subitems}
                        change={subitems}
                        disabled={busy}
                      />
                    )}
                    {!!row.subitems.length &&
                      !row.completed_at &&
                      row.subitems.every((s) => s.done) && (
                        <AppText variant="large">
                          모두 마쳤어요. 상위 할 일도 완료할까요?
                        </AppText>
                      )}
                    <AppButton
                      label={row.completed_at ? "완료 취소" : "완료하기"}
                      onPress={busy ? undefined : () => finish()}
                    />
                    <Row>
                      <View style={{ flex: 1 }}>
                        <AppButton
                          label="수정"
                          onPress={() =>
                            row.day ? changeStep("scope") : edit(false)
                          }
                        />
                      </View>
                      <AppIconButton
                        label="삭제"
                        icon="trash-2"
                        onPress={() => changeStep("delete")}
                      />
                    </Row>
                  </>
                )}
              </>
            )
          )}
        </View>
      </AppScreen>
    </AppModal>
  );
}
