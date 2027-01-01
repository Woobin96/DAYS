import { useDaysToast } from "@/components/DaysToast";
import { AppModal } from "@/components/Motion";
import { Image, View } from "react-native";
import { useState, useEffect } from "react";
import {
  AppButton,
  AppIconButton,
  AppHeader,
  AppText,
  AppScreen,
  Row,
  SectionHeader,
} from "@/components";
import {
  type Pair,
  type Entry,
  type Kind,
  names,
} from "@/services/together/model";
import { useTogether } from "./Store";
import { useAction } from "./Manage";
import { Field, Choices } from "../calendar/Inputs";
import { PickerField } from "@/components/PickerField";
import { pickPhoto, type Photo } from "@/services/dday/images";
import { upload, download } from "@/services/together/api";
import { localClock } from "@/utils/dates";
import { useTheme } from "@/theme";
const labels = {
  todo: "공유 To-Do",
  bucket: "버킷리스트",
  diary: "우리의 기록",
  anniversary: "직접 등록한 기념일",
};
function Picture({ path }: { path: string }) {
  const [visible, show] = useState(false);
  const [uri, set] = useState("");
  // Download only on request. No signed URL or attachment is persisted.
  useEffect(() => {
    if (!visible) return;
    let live = true;
    void download(path)
      .then((v) => {
        if (live) set(v);
      })
      .catch(() => {
        if (live) set("error");
      });
    return () => {
      live = false;
    };
  }, [path, visible]);
  if (!visible)
    return <AppButton label="사진 보기" onPress={() => show(true)} />;
  return uri && uri !== "error" ? (
    <Image
      resizeMode="contain"
      source={{ uri }}
      style={{ width: "100%", height: 230 }}
    />
  ) : (
    <AppText>
      {uri ? "사진을 불러오지 못했습니다." : "사진 불러오는 중…"}
    </AppText>
  );
}
export function Entries({ pair, kind }: { pair: Pair; kind: Kind }) {
  const { run, user } = useTogether(),
    { act, status, busy } = useAction(),
    { colors } = useTheme();
  const [edit, show] = useState<Entry | "new">();
  const rows = pair.entries.filter((e) => e.kind === kind);
  const tasks = kind === "todo" || kind === "bucket",
    done = rows.filter((e) => e.completed_at).length;
  return (
    <View
      style={{
        gap: 12,
        borderTopWidth: 1,
        borderColor: colors.border,
        paddingTop: 12,
      }}
    >
      <Row>
        <View style={{ flex: 1 }}>
          <SectionHeader>{labels[kind]}</SectionHeader>
        </View>
        <AppIconButton
          label={labels[kind] + " 추가"}
          icon="plus"
          onPress={() => show("new")}
        />
      </Row>
      {tasks && (
        <>
          <AppText style={{ color: colors.primary }}>
            {done} / {rows.length} 완료 ·{" "}
            {Math.round((done * 100) / (rows.length || 1))}%
          </AppText>
          <View
            style={{
              height: 5,
              borderRadius: 4,
              backgroundColor: colors.border,
            }}
          >
            <View
              style={{
                height: 5,
                borderRadius: 4,
                width: (done * 100) / (rows.length || 1) + "%",
                backgroundColor: colors.accent,
              }}
            />
          </View>
        </>
      )}
      {!rows.length && (
        <AppText style={{ color: colors.muted }}>
          아직 등록한 항목이 없어요.
        </AppText>
      )}
      {rows.map((e) => (
        <View
          key={e.id}
          style={{
            borderTopColor: colors.border,
            borderTopWidth: 1,
            paddingTop: 8,
            gap: 6,
          }}
        >
          <Row>
            {tasks && (
              <AppIconButton
                label={e.completed_by ? "완료 취소" : "완료"}
                icon={e.completed_by ? "check-square" : "square"}
                onPress={
                  busy
                    ? undefined
                    : () =>
                        void act(() =>
                          run("toggle", { id: e.id, revision: e.revision }),
                        )
                }
              />
            )}
            <View style={{ flex: 1, gap: 4 }}>
              <AppText
                variant="large"
                style={{
                  textDecorationLine: e.completed_at ? "line-through" : "none",
                }}
              >
                {e.title}
              </AppText>
              <AppText variant="caption" style={{ color: colors.muted }}>
                {tasks
                  ? e.assignee
                    ? names(pair, e.assignee)
                    : "함께"
                  : names(pair, e.author)}
                {e.day ? " · " + e.day : ""}
              </AppText>
            </View>
            {(kind !== "diary" || e.author === user) && (
              <AppIconButton
                icon="edit-2"
                label={e.title + " 수정"}
                onPress={() => show(e)}
              />
            )}
          </Row>
          {!!e.note && <AppText>{e.note}</AppText>}
          {e.completed_by && e.completed_at && (
            <AppText>
              {names(pair, e.completed_by)} ·{" "}
              {localClock(new Date(e.completed_at), "Asia/Seoul").date} 완료
            </AppText>
          )}
          {e.photo && <Picture key={e.photo} path={e.photo} />}
        </View>
      ))}
      {status}
      {edit && (
        <Editor
          pair={pair}
          kind={kind}
          old={edit === "new" ? undefined : edit}
          close={() => show(undefined)}
        />
      )}
    </View>
  );
}
function Editor({
  pair,
  kind,
  old,
  close,
}: {
  pair: Pair;
  kind: Kind;
  old?: Entry;
  close: () => void;
}) {
  const { run, user, today } = useTogether(),
    { act, status, busy } = useAction();
  const [title, name] = useState(old?.title ?? ""),
    [note, write] = useState(old?.note ?? ""),
    [day, date] = useState(old?.day ?? (old ? "" : today));
  const [assignee, assign] = useState(old?.assignee ?? ""),
    [photo, set] = useState<Photo | null>(),
    [confirm, ask] = useState(false);
  const tasks = kind === "todo" || kind === "bucket";
  const key = { id: old?.id, revision: old?.revision };
  const toast = useDaysToast();
  return (
    <AppModal visible animationType="slide" onRequestClose={close}>
      <AppScreen full>
        <AppHeader
          title={labels[kind]}
          right={<AppIconButton label="닫기" icon="x" onPress={close} />}
        />
        <Field label="제목" value={title} update={name} maxLength={200} />
        <Field
          label={kind === "diary" ? "본문" : "메모"}
          value={note}
          update={write}
          multiline
          maxLength={10000}
        />
        <PickerField
          clearable={tasks}
          label={
            kind === "bucket" ? "목표 날짜" : tasks ? "완료 예정일" : "날짜"
          }
          value={day}
          update={date}
        />
        {tasks && (
          <>
            <SectionHeader>담당자</SectionHeader>
            <Choices
              items={{
                "": "함께",
                ...Object.fromEntries(
                  pair.people.map((p) => [p.id, p.id === user ? "나" : p.name]),
                ),
              }}
              value={assignee}
              select={assign}
            />
          </>
        )}
        {kind === "diary" && (
          <>
            {photo ? (
              <Image
                style={{ height: 160 }}
                resizeMode="contain"
                source={{ uri: photo.uri }}
              />
            ) : photo !== null && old?.photo ? (
              <Picture path={old.photo} />
            ) : null}
            <AppButton
              label="사진 선택"
              onPress={
                busy
                  ? undefined
                  : () =>
                      void act(async () => {
                        const f = await pickPhoto(1280);
                        if (f) set(f);
                      })
              }
            />
            {(photo || old?.photo) && (
              <AppButton label="사진 제외" onPress={() => set(null)} />
            )}
          </>
        )}
        {status}
        <AppButton
          label="저장"
          onPress={
            busy || !title.trim()
              ? undefined
              : () =>
                  void act(async () => {
                    const path = photo
                      ? await upload(pair.id, user, photo.bytes)
                      : photo === null
                        ? null
                        : old?.photo;
                    await run("save", {
                      ...key,
                      kind,
                      title,
                      note,
                      day: day || null,
                      assignee: assignee || null,
                      photo: path,
                    });
                    toast.success(
                      kind === "anniversary"
                        ? "기념일이 저장되었습니다."
                        : kind === "diary"
                          ? path
                            ? "사진 기록이 저장되었습니다."
                            : "기록이 저장되었습니다."
                          : kind === "bucket"
                            ? old
                              ? "버킷리스트가 수정되었습니다."
                              : "버킷리스트가 등록되었습니다."
                            : old
                              ? "할 일이 수정되었습니다."
                              : "할 일이 등록되었습니다.",
                    );
                    close();
                  })
          }
        />
        {old &&
          (confirm ? (
            <>
              <AppButton
                label="삭제 확인"
                onPress={
                  busy
                    ? undefined
                    : () =>
                        void act(async () => {
                          await run("delete", key);
                          toast.success(
                            kind === "todo"
                              ? "할 일이 삭제되었습니다."
                              : "공유 기록이 삭제되었습니다.",
                          );
                          close();
                        })
                }
              />
              <AppButton label="취소" onPress={() => ask(false)} />
            </>
          ) : (
            <AppButton label="삭제" onPress={() => ask(true)} />
          ))}
      </AppScreen>
    </AppModal>
  );
}
