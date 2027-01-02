import { Columns } from "@/components/Layout";
import { AppModal } from "@/components/Motion";
import { updates } from "@/services/account/updates";
import { supportEmail } from "@/services/account/contact";
import { composeEmail, copyEmail } from "@/services/account/support";
import { Manage } from "../together/Manage";
import { FriendEntry, FriendSettings } from "../friends/Settings";
import { NoticeSettings } from "../notifications/Host";
import { useGoogle } from "../google/Store";
import { GooglePanel } from "../google/Panel";
import { useLocalSearchParams, useRouter } from "expo-router";
import { View, Pressable, Platform } from "react-native";
import { useState, useEffect } from "react";
import Feather from "@expo/vector-icons/Feather";
import { useDaysToast } from "@/components/DaysToast";
import { version } from "../developer/build";
import { useDeveloper } from "../developer/Mode";
import { useAds } from "../ads/Provider";
import { MyNative } from "../ads/Native";
import {
  AppScreen,
  AppHeader,
  AppText,
  Row,
  AppButton,
  AppCard,
  AppIconButton,
} from "@/components";
import { useTheme } from "@/theme";
import { modes } from "@/storage/preferences";
import brand from "@/constants/brand.json";
import { destinations } from "@/services/account/settings";
import { useSession } from "../auth/Session";
import { TextAction, useRequest } from "../auth/Form";
import { useSettings } from "./Settings";
import { Item, Group, Avatar, Hint } from "./Parts";
import { Document, Licenses } from "./Documents";
import { Profile } from "./Profile";
import { PersonalData } from "./Data";
import { Removal } from "./Removal";

const labels = { system: "시스템", light: "라이트", dark: "다크" };
const titles = {
  friends: "DAYS FRIENDS",
  profile: "프로필 편집",
  theme: "테마 설정",
  start: "앱 시작 화면",
  notifications: "알림 설정",
  google: "Google Calendar",
  privacy: "개인정보 처리방침",
  terms: "서비스 이용약관",
  data: "내 데이터 관리",
  licenses: "오픈소스 라이선스",
  changes: "업데이트 내역",
  delete: "회원 탈퇴",
  logout: "로그아웃",
};
type Panel = keyof typeof titles;
function Logout({ close }: { close: () => void }) {
  const { logout, preview } = useSession();
  const { busy, error, run } = useRequest();
  const { colors } = useTheme();
  return (
    <AppModal transparent onRequestClose={busy ? () => {} : close}>
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          backgroundColor: colors.scrim,
        }}
      >
        <AppCard style={{ width: "100%", maxWidth: 380, padding: 24 }}>
          <AppText variant="h3">
            {preview ? "미리보기를 종료할까요?" : "이 기기에서 로그아웃할까요?"}
          </AppText>
          <Hint>
            {preview
              ? "미리보기 기록은 사라집니다."
              : "이 기기의 로그인 세션을 종료합니다. 서버에 저장된 기록은 유지됩니다."}
          </Hint>
          {!!error && <Hint error>{error}</Hint>}
          <AppButton
            label={busy ? "처리 중…" : preview ? "미리보기 종료" : "로그아웃"}
            onPress={busy ? undefined : () => void run(logout)}
          />
          <TextAction label="취소" muted onPress={busy ? undefined : close} />
        </AppCard>
      </View>
    </AppModal>
  );
}
function Details({
  panel,
  close,
}: {
  panel: Exclude<Panel, "logout">;
  close: () => void;
}) {
  const toast = useDaysToast();
  const { mode, setMode } = useTheme();
  const { value, change } = useSettings();
  const [locked, lock] = useState(false);
  const { state } = useSession();
  function content() {
    switch (panel) {
      case "friends":
        return <FriendSettings lock={lock} close={close} />;
      case "theme":
        return (
          <Group title="이 기기의 테마">
            {modes.map((m) => (
              <Item
                key={m}
                icon={
                  m === "dark" ? "moon" : m === "light" ? "sun" : "smartphone"
                }
                label={labels[m]}
                selected={mode === m}
                onPress={() => {
                  if (mode !== m)
                    void setMode(m).then(
                      (latest) => {
                        if (latest) toast.success("테마가 변경되었습니다.");
                      },
                      () => toast.error("테마를 저장하지 못했습니다."),
                    );
                }}
              />
            ))}
          </Group>
        );
      case "start":
        return (
          <Group title="앱을 열 때 표시할 탭">
            {(
              Object.keys(destinations) as Array<keyof typeof destinations>
            ).map((k) => (
              <Item
                key={k}
                label={destinations[k]}
                selected={value.start === k}
                onPress={() => change({ start: k })}
              />
            ))}
          </Group>
        );
      case "profile":
        return state.account ? <Profile /> : null;
      case "delete":
        return state.account ? <Removal close={close} lock={lock} /> : null;
      case "data":
        return state.account ? <PersonalData /> : null;
      case "privacy":
      case "terms":
        return <Document kind={panel} />;
      case "licenses":
        return <Licenses />;
      case "google":
        return <GooglePanel />;
      case "notifications":
        return <NoticeSettings />;
      case "changes":
        return (
          <>
            {updates.map((release) => (
              <Group
                key={release.version}
                title={"DAYS " + release.version + " · " + release.title}
              >
                {release.notes.map((note) => (
                  <Item key={note} label={note} />
                ))}
              </Group>
            ))}
          </>
        );
    }
  }
  const header = (
    <Row>
      <AppIconButton
        icon="arrow-left"
        label="MY로 돌아가기"
        onPress={locked ? undefined : close}
      />
      <AppText variant="h2" accessibilityRole="header" style={{ flex: 1 }}>
        {titles[panel]}
      </AppText>
    </Row>
  );
  const document = panel === "terms" || panel === "privacy";
  return (
    <AppModal
      visible
      onRequestClose={locked ? () => {} : close}
      animationType="slide"
    >
      <AppScreen full header={document ? header : undefined}>
        {!document && header}
        {content()}
      </AppScreen>
    </AppModal>
  );
}
export default function Account() {
  const toast = useDaysToast();
  function contact(report: boolean) {
    void composeEmail(version, report).catch(() =>
      toast.error("메일 앱을 열 수 없어요. 아래 이메일 주소를 복사해 주세요."),
    );
  }
  const ads = useAds();
  const optionsRequired =
    ads.info?.privacyOptionsRequirementStatus === "REQUIRED";
  const developer = useDeveloper();
  const google = useGoogle();
  const { gc, friends } = useLocalSearchParams<{
    gc?: string;
    friends?: string;
  }>();
  const router = useRouter();
  const {
    state: { account },
    drafts,
    preview,
  } = useSession();
  const { colors, mode } = useTheme();
  const { value, change, failed } = useSettings();
  const [panel, set] = useState<Panel | undefined>(
    () => drafts.get("myPanel") as Panel | undefined,
  );
  function open(which?: Panel) {
    if (which) drafts.set("myPanel", which);
    else {
      drafts.delete("myPanel");
      drafts.delete("myOtp");
      drafts.delete("myProfile");
    }
    set(which);
  }
  const close = () => open();
  useEffect(() => {
    if (friends === "1") {
      open("friends");
      router.setParams({ friends: undefined });
    }
  }, [friends]);
  useEffect(() => {
    if (typeof gc !== "string" || preview || google.busy) return;
    router.setParams({ gc: undefined });
    open("google");
    if (
      drafts.has("gcReturning") ||
      (drafts.get("lastCalendarReturn") === gc && gc !== "denied")
    )
      return;
    drafts.set("lastCalendarReturn", gc);
    void google.run({ action: "finish", ticket: gc });
  }, [gc, google.busy, preview]);
  return (
    <AppScreen wide>
      <View style={{ gap: 16 }}>
        <AppHeader title="MY" />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="프로필 편집"
          disabled={!account}
          onPress={() => open("profile")}
        >
          <Row style={{ gap: 16 }}>
            <Avatar name={account?.nickname ?? "D"} uri={account?.avatar_url} />
            <View style={{ flex: 1, gap: 4 }}>
              <AppText variant="h2">
                {account?.nickname ?? "Preview Mode"}
              </AppText>
              <AppText style={{ color: colors.muted }}>
                {account?.email ?? "로그인 전"}
              </AppText>
              {account && (
                <AppText variant="caption" style={{ color: colors.primary }}>
                  {account.provider} 로그인
                </AppText>
              )}
            </View>
            {account && (
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: colors.surface,
                }}
              >
                <Feather name="edit-2" size={17} color={colors.text} />
              </View>
            )}
          </Row>
        </Pressable>
      </View>
      {failed && (
        <Hint error>
          이 기기의 설정을 읽거나 저장하지 못했습니다. 저장 공간을 확인해
          주세요.
        </Hint>
      )}
      <Columns
        main={
          <>
            <FriendEntry open={() => open("friends")} />
            <Group title="화면과 사용 환경">
              <Item
                icon="moon"
                label="테마"
                value={labels[mode]}
                onPress={() => open("theme")}
              />
              <Item
                icon="home"
                label="앱 시작 화면"
                value={destinations[value.start]}
                onPress={() => open("start")}
              />
              <Item icon="globe" label="언어" value="한국어" />
              {Platform.OS === "web" ? (
                <Item
                  icon="smartphone"
                  label="햅틱 피드백"
                  value="모바일 전용"
                  muted
                />
              ) : (
                <Item
                  icon="smartphone"
                  label="햅틱 피드백"
                  selected={value.haptic}
                  toggle={(haptic) => change({ haptic })}
                />
              )}
              <Item
                icon="bell"
                label="알림 설정"
                value="권한 · 수신 설정"
                onPress={() => open("notifications")}
              />
            </Group>
            <Group title="캘린더 표시">
              <Item
                icon="clock"
                label="시간 형식"
                value={value.hour12 ? "12시간" : "24시간"}
                onPress={() => change({ hour12: !value.hour12 })}
              />
              <Item
                icon="heart"
                label="D-Day 표시"
                selected={value.days}
                toggle={(days) => change({ days })}
              />
              <Item
                icon="check-square"
                label="To-Do 표시"
                selected={value.tasks}
                toggle={(tasks) => change({ tasks })}
              />
              <Item
                icon="check-circle"
                label="완료된 To-Do 표시"
                muted={!value.tasks}
                selected={value.completed && value.tasks}
                toggle={(completed) => change({ completed })}
              />
            </Group>
            <Group title="연결과 공유">
              {account && <Manage />}
              <Item
                icon="link"
                label="Google Calendar"
                value={
                  !google.ready
                    ? "확인 중"
                    : google.error === "reauth"
                      ? "재연결 필요"
                      : google.state.connection
                        ? google.error
                          ? "동기화 확인"
                          : "연결됨"
                        : google.error
                          ? "연결 확인"
                          : "미연결"
                }
                onPress={() => open("google")}
              />
            </Group>
          </>
        }
        aside={
          <>
            <Group title="개인정보와 보안">
              {ads.enabled && (optionsRequired || ads.consent === "failed") && (
                <Item
                  icon="sliders"
                  label="광고 개인정보 선택"
                  value={ads.consent === "failed" ? "다시 시도" : undefined}
                  onPress={
                    ads.available && ads.consent !== "checking"
                      ? () => void ads.refresh(optionsRequired)
                      : undefined
                  }
                />
              )}
              <Item
                icon="database"
                label="내 데이터 관리"
                value={preview ? "로그인 필요" : "조회 · 내보내기"}
                onPress={preview ? undefined : () => open("data")}
              />
              <Item
                icon="shield"
                label="개인정보 처리방침"
                onPress={() => open("privacy")}
              />
              <Item
                icon="file-text"
                label="서비스 이용약관"
                onPress={() => open("terms")}
              />
            </Group>
            <Group title="도움말">
              {Platform.OS === "android" && (
                <Item
                  icon="grid"
                  label="홈 화면 위젯"
                  value="홈 화면 길게 누르기 → 위젯 → DAYS"
                />
              )}
              <Item
                icon="mail"
                label="개발자 문의"
                onPress={() => contact(false)}
              />
              <Item
                icon="alert-circle"
                label="오류 신고"
                onPress={() => contact(true)}
              />
              <View style={{ gap: 8, paddingVertical: 12 }}>
                <Hint>
                  메일 앱이 없으면 아래 주소로 보내 주세요. 비밀번호와 인증번호,
                  개인 일정은 제외해 주세요.
                </Hint>
                <AppText selectable>{supportEmail}</AppText>
                <AppButton
                  label="이메일 주소 복사"
                  onPress={() =>
                    void copyEmail().then(
                      () => toast.success("이메일 주소를 복사했어요."),
                      () => toast.error("주소를 길게 눌러 직접 복사해 주세요."),
                    )
                  }
                />
              </View>
            </Group>
            <Group title="앱 정보">
              <Item icon="info" label="앱 이름" value={brand.name} />
              <Item icon="package" label="앱 버전" value={version} />
              <Item
                icon="book-open"
                label="오픈소스 라이선스"
                onPress={() => open("licenses")}
              />
              <Item
                icon="list"
                label="업데이트 내역"
                onPress={() => open("changes")}
              />
            </Group>
          </>
        }
      />
      {developer.enabled && (
        <Item icon="tool" label="Developer Mode" onPress={developer.open} />
      )}
      <View>
        <TextAction
          label={preview ? "미리보기 종료" : "로그아웃"}
          onPress={() => open("logout")}
        />
        {!preview && (
          <Pressable
            accessibilityRole="button"
            onPress={() => open("delete")}
            style={{
              minHeight: 48,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <AppText style={{ color: colors.error }}>회원 탈퇴</AppText>
          </Pressable>
        )}
      </View>
      <View style={{ alignItems: "center", gap: 4 }}>
        <AppText variant="h3">
          {brand.name}
          <AppText variant="h3" style={{ color: colors.primary }}>
            .
          </AppText>
        </AppText>
        <AppText variant="caption" style={{ color: colors.muted }}>
          {brand.slogan}
        </AppText>
      </View>
      {!panel && <MyNative />}
      {panel === "logout" ? (
        <Logout close={close} />
      ) : panel ? (
        <Details panel={panel} close={close} />
      ) : null}
    </AppScreen>
  );
}
