import { useEffect, useState, useRef } from "react";
import { View, Platform } from "react-native";
import { Image } from "expo-image";
import { AppButton, AppText, AppSkeleton, AppDivider } from "@/components";
import { useTheme } from "@/theme";
import { useSession } from "../auth/Session";
import { useRequest } from "../auth/Form";
import { useDays } from "../dday/Store";
import { useSettings } from "./Settings";
import { Group, Hint, Item } from "./Parts";
import { archive, checkOwner } from "@/services/account/repository";
import {
  type Archive,
  labels,
  serialize,
  type Format,
} from "@/services/account/export";
import { saveFile } from "@/services/account/save";

function Photos() {
  const { items, repo, failed, load } = useDays();
  const [image, show] = useState<string>();
  const { busy, error, run } = useRequest();
  const pictures = items?.filter((d) => d.background_image_path);
  if (failed) return <AppButton label="사진 목록 다시 시도" onPress={load} />;
  if (!pictures) return <AppSkeleton />;
  if (!pictures.length) return <Hint>등록된 디데이 사진이 없습니다.</Hint>;
  return (
    <View style={{ gap: 8 }}>
      {pictures.map((d) => (
        <Item
          key={d.id}
          label={d.title}
          icon="image"
          onPress={
            busy
              ? undefined
              : () =>
                  void run(async () => {
                    show(undefined);
                    show(await repo.image(d.background_image_path!, true));
                  })
          }
        />
      ))}
      {image && (
        <Image
          source={image}
          cachePolicy="none"
          contentFit="contain"
          onError={() => show(undefined)}
          style={{ height: 220, width: "100%" }}
        />
      )}
      {error && (
        <Hint error>
          사진을 가져오지 못했습니다. 항목을 다시 선택해 주세요.
        </Hint>
      )}
    </View>
  );
}
export function PersonalData() {
  const { state } = useSession(),
    account = state.account!;
  const { value } = useSettings(),
    { mode } = useTheme();
  const [data, set] = useState<Archive>(),
    [retry, bump] = useState(0),
    [failed, fail] = useState(false),
    [section, select] = useState(""),
    [limit, more] = useState(20);
  const [notice, tell] = useState("");
  const { busy, error, run } = useRequest();
  const active = useRef(false);
  useEffect(() => {
    let live = true;
    active.current = true;
    fail(false);
    archive(account, value, mode).then(
      (d) => {
        if (live) set(d);
      },
      () => {
        if (live) fail(true);
      },
    );
    return () => {
      active.current = false;
      live = false;
    };
  }, [account, value, mode, retry]);
  function download(format: Format) {
    void run(async () => {
      tell("");
      const latest = await archive(account, value, mode);
      const file = serialize(latest, format);
      await checkOwner(account.id);
      if (!active.current) return;
      set(latest);
      const saved = await saveFile(file, format, account.id);
      tell(
        !saved
          ? "저장을 취소했어요."
          : Platform.OS === "web"
            ? "다운로드를 요청했어요. 브라우저에서 파일을 확인해 주세요."
            : Platform.OS === "android"
              ? "선택한 폴더에 저장했어요."
              : "공유 창에서 저장 결과를 확인해 주세요.",
      );
    });
  }
  if (failed)
    return (
      <>
        <Hint error>
          데이터를 읽지 못했습니다. 연결과 서버 설정을 확인해 주세요.
        </Hint>
        <AppButton label="다시 시도" onPress={() => bump((n) => n + 1)} />
      </>
    );
  if (!data) return <AppSkeleton />;
  const entries = Object.keys(labels);
  const details =
    section && section !== "images" ? (
      <View style={{ gap: 12, paddingBottom: 16 }}>
        {!data[section].length && <Hint>저장된 항목이 없습니다.</Hint>}
        {data[section].slice(0, limit).map((r, i) => (
          <View key={i} style={{ gap: 6 }}>
            <AppDivider />
            <AppText variant="large">
              {String(
                r.title ?? r.name ?? r.nickname ?? r.kind ?? labels[section],
              )}
            </AppText>
            <AppText selectable>
              {Object.entries(r)
                .filter(
                  ([k, v]) =>
                    v != null &&
                    v !== "" &&
                    !/(^id$|_id$|^title$|^name$|^nickname$)/.test(k),
                )
                .map(
                  ([k, v]) =>
                    (keys[k] ?? k) +
                    " · " +
                    (typeof v === "boolean"
                      ? v
                        ? "예"
                        : "아니요"
                      : k === "subitems" && Array.isArray(v)
                        ? v
                            .map((s) => (s.done ? "☑ " : "□ ") + s.title)
                            .join(", ") || "없음"
                        : typeof v === "object"
                          ? JSON.stringify(v)
                          : displayOption(k, String(v))),
                )
                .join("\n")}
            </AppText>
          </View>
        ))}
        {limit < data[section].length && (
          <AppButton label="더 보기" onPress={() => more(limit + 20)} />
        )}
      </View>
    ) : null;
  const subitems = [...data.task_items, ...data.task_occurrences].reduce(
    (sum, r) => sum + (Array.isArray(r.subitems) ? r.subitems.length : 0),
    0,
  );
  return (
    <>
      <Group title="데이터 내보내기">
        <Item
          icon="download"
          label="JSON 저장"
          onPress={busy ? undefined : () => download("json")}
        />
        <Item
          icon="download"
          label="CSV 저장"
          onPress={busy ? undefined : () => download("csv")}
        />
      </Group>
      <Hint>
        프로필과 이메일, 일정·디데이·할 일, 설정 및 확인 이력을 포함합니다.
        파일은 암호화되지 않습니다. 사진과 접근 주소는 제외됩니다.
      </Hint>
      {(notice || busy || error) && (
        <Hint error={!!error}>
          {error
            ? "저장하지 못했습니다. 파일 형식을 다시 선택해 주세요."
            : busy
              ? "파일을 준비하고 있어요."
              : notice}
        </Hint>
      )}
      <Group title="저장된 데이터">
        {entries.map((key) => (
          <View key={key}>
            <Item
              label={labels[key]}
              value={String(data[key].length) + "건"}
              onPress={() => {
                select(key === section ? "" : key);
                more(20);
              }}
            />
            {section === key && details}
          </View>
        ))}
        <Item label="하위 할 일 · 회차 포함" value={subitems + "건"} />
        <Item
          label="디데이 이미지"
          value={
            String(data.dday_items.filter((r) => r.hasImage).length) + "장"
          }
          onPress={() => select(section === "images" ? "" : "images")}
        />
        {section === "images" && <Photos />}
        <Item label="로그인 방식" value={account.provider} />
      </Group>
    </>
  );
}
const keys: Record<string, string> = {
  kind: "문서",
  color: "색상",
  source_type: "종류",
  read_only: "읽기 전용",
  built_in: "기본 항목",
  original_day: "원래 날짜",
  original_date: "원래 날짜",
  cutoff: "반복 중단일",
  cancelled: "취소",
  reminder_minutes: "알림 희망 시간(분 전)",
  calculation_type: "계산 방식",
  annual: "매년 반복",
  leap_day_policy: "윤일 규칙",
  auto_days: "자동 기념일",
  milestones: "기념일",
  icon: "아이콘",
  background_color: "배경색",
  text_color: "글자색",
  image_overlay: "사진 명암",
  zoom: "확대",
  x: "가로 위치",
  y: "세로 위치",
  is_pinned: "고정",
  is_featured: "대표",
  sort_order: "정렬 순서",
  calendarMode: "캘린더 보기",
  ddayLayout: "디데이 보기",
  ddaySort: "디데이 정렬",
  taskView: "할 일 보기",
  account: "계정",
  auto_sync: "자동 동기화",
  calendar: "캘린더",
  zone: "시간대",
  role: "접근 권한",
  selected: "선택",
  last_success: "마지막 동기화",
  default: "기본 저장",
  status: "상태",
  email: "이메일",
  provider: "로그인",
  hasImage: "사진",
  description: "메모",
  category: "분류",
  location: "장소",
  target_date: "기준일",
  start_date: "시작일",
  end_date: "종료일",
  all_day: "종일",
  start_at: "시작",
  end_at: "종료",
  created_at: "등록",
  updated_at: "수정",
  due_date: "마감일",
  due_time: "마감 시각",
  timezone: "시간대",
  completed_at: "완료 시각",
  priority: "우선순위",
  subitems: "하위 할 일",
  recurrence_rule: "반복",
  show_in_calendar: "캘린더 표시",
  decision: "기록",
  version: "버전",
  recorded_at: "기록 시각",
  monday: "월요일 시작",
  start: "시작 탭",
  theme: "테마",
  hour12: "12시간 형식",
  days: "디데이",
  tasks: "할 일",
  completed: "완료 표시",
  haptic: "햅틱",
  language: "언어",
};
function displayOption(key: string, v: string) {
  const names: Record<string, string> = {
    personal: "개인",
    urgent: "긴급",
    high: "높음",
    normal: "보통",
    low: "낮음",
    read: "읽음",
    agree: "동의",
    decline: "거절",
    withdraw: "철회",
    privacy: "개인정보 처리방침",
    terms: "서비스 이용약관",
    collection: "수집·이용 동의",
    ko: "한국어",
    light: "라이트",
    dark: "다크",
    system: "시스템",
    today: "Today",
    calendar: "Calendar",
    dday: "D-Day",
    task: "Task",
    my: "MY",
    month: "월간",
    week: "주간",
    day: "일간",
    agenda: "목록",
  };
  return [
    "priority",
    "kind",
    "decision",
    "language",
    "theme",
    "start",
    "calendarMode",
    "source_type",
  ].includes(key) && Object.hasOwn(names, v)
    ? names[v]
    : v;
}
