import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import {
  AppText,
  AppButton,
  AppChip,
  AppSwitch,
  Row,
  AppSkeleton,
} from "@/components";
import { useTheme } from "@/theme";
import { useSession } from "../auth/Session";
import { Group, Hint, Item } from "../account/Parts";
import { useGoogle } from "./Store";
import { messages, writable } from "@/services/google/model";
import { Choices } from "../calendar/Inputs";

export function SyncStatus({
  showDisconnected = false,
}: {
  showDisconnected?: boolean;
}) {
  const { state, busy, error, run, ready } = useGoogle();
  const router = useRouter();
  if (!state.connection && !showDisconnected) return null;
  if (!ready) return <AppSkeleton />;
  if (busy) return <Hint>Google Calendar 동기화 중</Hint>;
  if (!error && state.calendars.some((c) => c.selected)) return null;
  if (!showDisconnected && !error) return null;
  const settings =
    !state.connection ||
    error === "reauth" ||
    !state.calendars.some((c) => c.selected);
  return (
    <Row style={{ flexWrap: "wrap" }}>
      <View style={{ flex: 1 }}>
        <Hint error={!!error}>
          {error
            ? messages[error]
            : !state.connection
              ? "Google Calendar를 연결하고 모든 일정을 한곳에서 관리하세요."
              : "MY에서 동기화할 캘린더를 선택해 주세요."}
        </Hint>
      </View>
      <AppChip
        label={settings ? "MY 열기" : "다시 시도"}
        selected={false}
        onPress={() => (settings ? router.navigate("/my") : void run())}
      />
    </Row>
  );
}
const roles: Record<string, string> = {
  reader: "읽기 전용",
  owner: "소유자",
  writer: "편집 가능",
  freeBusyReader: "시간 정보만",
};
export function GooglePanel() {
  const { preview } = useSession();
  const {
    state: { connection: conn, calendars },
    busy,
    error,
    ready,
    run,
  } = useGoogle();
  const [confirm, ask] = useState(false);
  const { colors } = useTheme();
  const selected = calendars.filter((c) => c.selected);
  const recent = selected.map((c) => c.last_success).sort()[0];
  const change = (params: object) =>
    void run({ action: "settings", ...params });
  const connect = () => void run({ action: "connect" });
  if (preview)
    return <Hint>Google Calendar를 연결하려면 먼저 로그인해 주세요.</Hint>;
  if (!ready) return <AppSkeleton />;
  if (confirm)
    return (
      <>
        <AppText variant="h2">Google Calendar 연결을 해제할까요?</AppText>
        <Hint>
          Google의 원본 일정과 DAYS 개인 일정은 유지됩니다. Google 권한을 철회한
          다음 연결 정보, 동기화 기록, 일정 사본과 연결 관계를 지웁니다.
          DAYS에서 Google 일정 표시와 동기화가 중단됩니다.
        </Hint>
        {error && <Hint error>{messages[error]}</Hint>}
        <AppButton
          label={busy ? "해제 중…" : "연결 해제 확인"}
          onPress={
            busy
              ? undefined
              : () =>
                  void run({ action: "disconnect" }).then((ok) => {
                    if (ok) ask(false);
                  })
          }
        />
        <AppButton label="취소" onPress={busy ? undefined : () => ask(false)} />
      </>
    );
  return (
    <>
      {busy && <Hint>Google Calendar 동기화 중</Hint>}
      {!!error && !busy && (
        <View style={{ gap: 10 }}>
          <Hint error>
            {messages[error] ?? "일정을 동기화하지 못했습니다."}
          </Hint>
          <AppButton
            label={error === "reauth" ? "다시 연결" : "다시 시도"}
            onPress={
              error === "reauth"
                ? connect
                : () => void run({ action: conn ? "sync" : "refresh" })
            }
          />
        </View>
      )}
      {!conn ? (
        <>
          <View style={{ gap: 12 }}>
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 14,
                backgroundColor: colors.surface,
                borderTopWidth: 8,
                borderColor: colors.blue,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <AppText variant="h2" style={{ color: colors.blue }}>
                31
              </AppText>
            </View>
            <AppText variant="h2">
              Google Calendar를 연결하고 모든 일정을 한곳에서 관리하세요.
            </AppText>
            <Hint>
              로그인과 별도로 Google 계정 한 개를 연결할 수 있습니다. 다른
              Google 계정도 선택할 수 있어요.
            </Hint>
          </View>
          <Group title="요청하는 권한">
            <Item icon="list" label="캘린더 목록과 접근 권한 조회" />
            <Item
              icon="edit-3"
              label="선택한 캘린더의 일정 조회·추가·수정·삭제"
            />
          </Group>
          <Hint>
            Google이 부여하는 일정 권한은 접근 가능한 캘린더 전반에 적용됩니다.
            DAYS는 선택한 캘린더의 제목, 메모, 장소, 시간과 반복 정보 등을
            서버에 저장해 표시합니다. 연결 해제는 이 화면에서 할 수 있습니다.
          </Hint>
          <AppButton
            label="Google 계정 연결"
            onPress={busy ? undefined : connect}
          />
        </>
      ) : (
        <>
          <Group title="연결 계정">
            <Item
              icon="link"
              label={conn.account}
              value={error === "reauth" ? "재연결 필요" : "연결됨"}
            />
            <Item
              label="마지막 전체 성공"
              value={
                recent && selected.every((c) => c.last_success)
                  ? new Date(recent).toLocaleString("ko-KR")
                  : "기록 없음"
              }
            />
            <Item
              label="자동 동기화"
              muted={busy}
              selected={conn.auto_sync}
              toggle={(auto) => change({ auto })}
            />
          </Group>
          <Hint>
            앱을 사용하는 동안에만 자동으로 새 일정을 확인합니다. 캘린더를
            선택하면 첫 동기화를 시작합니다.
          </Hint>
          <AppButton
            label="지금 동기화"
            onPress={busy ? undefined : () => void run()}
          />
          <Group title="동기화할 캘린더">
            {calendars.map((c) => (
              <View key={c.calendar_id} style={{ paddingVertical: 10 }}>
                <Row>
                  <View
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: 6,
                      backgroundColor: c.color,
                    }}
                  />
                  <View style={{ flex: 1, gap: 4 }}>
                    <AppText variant="large">{c.name}</AppText>
                    <AppText variant="caption" style={{ color: colors.muted }}>
                      {c.is_primary ? "기본 · " : ""}
                      {roles[c.role] ?? "접근 제한"} · {c.zone}
                    </AppText>
                    {c.selected && (
                      <AppText
                        variant="caption"
                        style={{
                          color: c.problem ? colors.error : colors.muted,
                        }}
                      >
                        {c.problem
                          ? "동기화 실패"
                          : c.last_success
                            ? new Date(c.last_success).toLocaleString("ko-KR")
                            : "동기화 대기"}
                      </AppText>
                    )}
                  </View>
                  <AppSwitch
                    accessibilityLabel={c.name + " 동기화"}
                    thumbColor={c.selected ? colors.onPrimary : colors.surface}
                    disabled={
                      busy || !["reader", "writer", "owner"].includes(c.role)
                    }
                    value={c.selected}
                    onValueChange={(v) =>
                      change({ calendar: c.calendar_id, selected: v })
                    }
                  />
                </Row>
              </View>
            ))}
          </Group>
          <View style={{ gap: 10 }} pointerEvents={busy ? "none" : "auto"}>
            <AppText variant="large">기본 저장 캘린더</AppText>
            <Hint>
              새 디데이는 선택한 Google 저장 대상에 종일 일정으로 추가합니다.
              DAYS를 선택하면 동기화를 켠 Google 기본 캘린더에 추가합니다. 기존
              디데이는 처음 연결한 대상을 유지합니다.
            </Hint>
            <Choices
              items={{
                local: "DAYS",
                ...Object.fromEntries(
                  calendars
                    .filter(writable)
                    .map((c) => [c.calendar_id, c.name]),
                ),
              }}
              value={conn.default_calendar ?? "local"}
              select={(v) => change({ target: v === "local" ? null : v })}
            />
          </View>
          <AppButton
            label="목록 새로고침"
            onPress={busy ? undefined : () => void run({ action: "list" })}
          />
          <AppButton
            label="연결 해제"
            onPress={busy ? undefined : () => ask(true)}
          />
        </>
      )}
    </>
  );
}
