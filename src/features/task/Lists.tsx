import { useDaysToast } from "@/components/DaysToast";
import {AppModal} from "@/components/Motion";
import { useState, useRef } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import {
  AppHeader,
  AppScreen,
  AppButton,
  AppText,
  AppIconButton,
  Row,
  ErrorState,
  SectionHeader,
} from "@/components";
import { Choices, Colors, Field } from "../calendar/Inputs";
import type { TaskList } from "@/services/task/model";
import { useTheme } from "@/theme";
import { useTasks } from "./Store";

export function ListChoices({
  value,
  change,
  exclude,
}: {
  value: string;
  change: (id: string) => void;
  exclude?: string;
}) {
  const { lists } = useTasks();
  return (
    <Choices
      items={Object.fromEntries(
        lists
          .filter((l) => l.id !== exclude)
          .map((l) => [l.id, l.icon + " " + l.name]),
      )}
      value={value}
      select={change}
    />
  );
}
export function ListDialog() {
  const toast = useDaysToast();
  const { colors } = useTheme();
  const { lists, userId, open, repo, refresh, loadLists } = useTasks();
  const [draft, set] = useState<TaskList>(),
    [moving, move] = useState(false);
  const [target, choose] = useState("personal");
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  const lock = useRef(false);
  function edit(d?: TaskList) {
    set(d);
    choose("personal");
    move(false);
    fail("");
  }
  function close() {
    if (!lock.current) {
      if (draft) edit();
      else open();
    }
  }
  async function save() {
    if (lock.current || !draft) return;
    const isNew = !lists.some((l) => l.id === draft.id);
    if (
      !moving &&
      (!draft.name.trim() ||
        !draft.icon.trim() ||
        !Number.isInteger(draft.sort_order) ||
        draft.sort_order < 0 ||
        draft.sort_order > 999999)
    ) {
      fail("이름, 아이콘과 순서(0~999999)를 확인해 주세요.");
      return;
    }
    lock.current = true;
    wait(true);
    try {
      if (moving) await repo.move(draft.id, target);
      else
        await repo.saveList(
          { ...draft, name: draft.name.trim(), icon: draft.icon.trim() },
          isNew,
        );
      await loadLists();
      refresh();
      edit();
      toast.success(moving ? "목록이 삭제되었습니다." : "목록이 저장되었습니다.");
    } catch (e) {
      toast.error("목록을 변경하지 못했습니다.");
      fail(
        (e as Error).message === "name"
          ? "이미 사용 중인 목록 이름이에요."
          : "목록을 변경하지 못했어요. 다시 시도해 주세요.",
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <AppModal animationType="slide" onRequestClose={close}>
      <AppScreen full>
        <AppHeader
          title={moving ? "목록 삭제" : "목록 관리"}
          right={<AppIconButton icon="x" label="닫기" onPress={close} />}
        />
        {!draft ? (
          <View style={{ gap: 8 }}>
            <AppButton
              label="+ 목록 추가"
              onPress={() =>
                edit({
                  id: randomUUID(),
                  name: "",
                  icon: "✎",
                  color: "blue",
                  user_id: userId,
                  sort_order: lists.length + 1,
                })
              }
            />
            {lists.map((l) => (
              <Row key={l.id} style={{ minHeight: 48 }}>
                <AppText variant="h3" style={{ color: colors[l.color] }}>
                  {l.icon}
                </AppText>
                <AppText variant="large" style={{ flex: 1 }}>
                  {l.name}
                  {l.id === "personal" ? " · 기본" : ""}
                </AppText>
                <AppText style={{ color: colors.muted }}>
                  {l.sort_order}
                </AppText>
                <AppIconButton
                  label={l.name + " 목록 수정"}
                  icon="edit-2"
                  onPress={() => edit(l)}
                />
              </Row>
            ))}
          </View>
        ) : (
          <>
            {moving ? (
              <>
                <SectionHeader>할 일을 옮길 목록을 선택하세요.</SectionHeader>
                <AppText>반복 기록과 하위 할 일도 함께 옮깁니다.</AppText>
                <ListChoices
                  value={target}
                  change={choose}
                  exclude={draft.id}
                />
              </>
            ) : (
              <>
                <Field
                  label="목록 이름"
                  value={draft.name}
                  update={(name) => set({ ...draft, name })}
                  maxLength={30}
                />
                <Field
                  label="목록 아이콘"
                  value={draft.icon}
                  update={(icon) => set({ ...draft, icon })}
                  maxLength={16}
                />
                <Colors
                  value={draft.color}
                  select={(color) => set({ ...draft, color })}
                />
                <Field
                  label="목록 순서"
                  value={String(draft.sort_order)}
                  update={(v) => {
                    if (/^\d{0,6}$/.test(v))
                      set({ ...draft, sort_order: Number(v) });
                  }}
                />
              </>
            )}
            {!!error && <ErrorState message={error} />}
            <AppButton
              label={moving ? "옮기고 목록 삭제" : "목록 저장"}
              onPress={busy ? undefined : save}
            />
            {!moving &&
              draft.id !== "personal" &&
              lists.some((l) => l.id === draft.id) && (
                <AppButton label="목록 삭제" onPress={() => move(true)} />
              )}
          </>
        )}
      </AppScreen>
    </AppModal>
  );
}
