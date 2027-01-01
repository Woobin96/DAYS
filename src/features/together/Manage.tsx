import { TogetherError } from "@/services/together/api";
import { useDaysToast } from "@/components/DaysToast";
import { AppModal } from "@/components/Motion";
import { useState, useEffect } from "react";
import { Share, View, Platform, Image } from "react-native";
import {
  AppButton,
  AppHeader,
  AppIconButton,
  AppText,
  AppCard,
  AppScreen,
  Row,
} from "@/components";
import { useTheme } from "@/theme";
import { useTogether } from "./Store";
import { Item } from "../account/Parts";
import { Field } from "../calendar/Inputs";
import { PickerField } from "@/components/PickerField";
import { pending } from "@/services/together/invite";
import type { Person, Pair } from "@/services/together/model";
import { sprites } from "../friends/assets";
import { useLocalSearchParams, useRouter } from "expo-router";
import brand from "@/constants/brand.json";

export function People({ people }: { people: Person[] }) {
  const { user } = useTogether(),
    { colors } = useTheme();
  return (
    <Row>
      {people.map((p) => (
        <View key={p.id} style={{ alignItems: "center", gap: 6, flex: 1 }}>
          {p.friend && sprites[p.friend] ? (
            <Image
              style={{ width: 64, height: 64 }}
              source={sprites[p.friend].static}
            />
          ) : (
            <AppText variant="h1">{p.name.slice(0, 1)}</AppText>
          )}
          <AppText variant="large">{p.name}</AppText>
          <AppText variant="caption" style={{ color: colors.muted }}>
            {p.id === user ? "나" : "상대방"}
          </AppText>
        </View>
      ))}
    </Row>
  );
}
export function useAction() {
  const toast = useDaysToast();
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function act(fn: () => Promise<unknown>) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      toast.error("요청을 처리하지 못했습니다. 연결을 확인해 주세요.");
      fail(
        e instanceof TogetherError && e.message
          ? e.message
          : "처리하지 못했습니다. 다시 시도해 주세요.",
      );
    } finally {
      wait(false);
    }
  }
  const { colors } = useTheme();
  return {
    busy,
    act,
    status: busy ? (
      <AppText>처리 중…</AppText>
    ) : error ? (
      <AppText accessibilityRole="alert" style={{ color: colors.error }}>
        {error}
      </AppText>
    ) : null,
  };
}
export function Manage() {
  const { pair, refresh, error } = useTogether();
  const [open, show] = useState(false),
    [initial, seed] = useState("");
  const { invite } = useLocalSearchParams(),
    router = useRouter();
  useEffect(() => {
    let live = true;
    void pending()
      .then((code) => {
        if (code && live) {
          seed(code);
          show(true);
          if (invite) router.setParams({ invite: undefined });
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [invite, router]);
  function close() {
    show(false);
    seed("");
    void pending("").catch(() => {});
  }
  return (
    <>
      <Item
        icon="users"
        label={pair ? "커플 관리" : "커플 연결하기"}
        value={pair?.nickname}
        onPress={() => {
          show(true);
          void refresh();
        }}
      />
      {open && (
        <AppModal onRequestClose={close} animationType="slide">
          <AppScreen full>
            <AppHeader
              title="커플 관리"
              right={<AppIconButton icon="x" label="닫기" onPress={close} />}
            />
            {error ? (
              <>
                <AppText>
                  커플 서비스에 연결할 수 없습니다. 기존 개인 기능은 계속 이용할
                  수 있어요.
                </AppText>
                <AppButton label="다시 시도" onPress={() => void refresh()} />
              </>
            ) : pair ? (
              <Profile
                key={pair.id + ":" + pair.revision}
                pair={pair}
                close={close}
              />
            ) : (
              <Connect key={initial} initial={initial} close={close} />
            )}
          </AppScreen>
        </AppModal>
      )}
    </>
  );
}
function Connect({ initial, close }: { initial: string; close: () => void }) {
  const { run } = useTogether(),
    { act, busy, status } = useAction();
  const [mine, issue] = useState(""),
    [code, set] = useState(initial),
    [inviter, review] = useState<Person>();
  const [copiedLink, copied] = useState(false);
  const link =
    (Platform.OS === "web"
      ? window.location.origin + "/invite"
      : brand.scheme + "://invite") +
    "?code=" +
    mine;
  return (
    <>
      <AppCard>
        <AppText variant="h2">둘만의 공간을 시작하세요</AppText>
        <AppText>
          각자의 개인 일정은 그대로 유지돼요. 직접 공유한 항목만 함께 볼 수
          있어요.
        </AppText>
        {mine && (
          <>
            <AppText selectable>{mine}</AppText>
            <AppText selectable>{link}</AppText>
            <AppText>24시간 동안 한 번만 사용할 수 있어요.</AppText>
            <AppButton
              label="초대 링크 공유"
              onPress={() =>
                void act(async () => {
                  if (Platform.OS === "web") {
                    if (navigator.share) await navigator.share({ text: link });
                    else {
                      await navigator.clipboard.writeText(link);
                      copied(true);
                    }
                  } else await Share.share({ message: link });
                })
              }
            />
            {copiedLink && <AppText>링크를 복사했습니다.</AppText>}
            <AppButton
              label="초대 코드 폐기"
              onPress={() =>
                void act(async () => {
                  await run("revoke");
                  issue("");
                })
              }
            />
          </>
        )}
        <AppButton
          label={mine ? "새 코드 발급" : "초대 코드 생성"}
          onPress={
            busy
              ? undefined
              : () =>
                  void act(async () => {
                    issue(await run<string>("issue"));
                    copied(false);
                  })
          }
        />
      </AppCard>
      <AppCard>
        <Field
          label="초대 코드 입력"
          value={code}
          update={(s) => {
            if (!busy) set(s.trim().split("code=").pop() ?? "");
            review(undefined);
          }}
        />
        {inviter ? (
          <>
            <AppText variant="large">{inviter.name} 님과 연결할까요?</AppText>
            <AppButton
              label="초대 수락"
              onPress={
                busy
                  ? undefined
                  : () =>
                      void act(async () => {
                        await run("accept", { code });
                        close();
                      })
              }
            />
          </>
        ) : (
          <AppButton
            label="초대한 사람 확인"
            onPress={
              busy || !code
                ? undefined
                : () =>
                    void act(async () => {
                      const p = await run<Person & { error?: string }>(
                        "review",
                        { code },
                      );
                      if (!p?.name)
                        throw new TogetherError(
                          p?.error === "limit"
                            ? "10분 후 다시 시도해 주세요."
                            : "본인의 코드이거나 만료된 초대입니다.",
                        );
                      review(p);
                    })
            }
          />
        )}
      </AppCard>
      {status}
    </>
  );
}
function Profile({ pair, close }: { pair: Pair; close: () => void }) {
  const toast = useDaysToast();
  const { run, today } = useTogether(),
    { act, busy, status } = useAction();
  const [nickname, name] = useState(pair.nickname),
    [since, date] = useState(pair.since),
    [confirm, ask] = useState(false);
  return (
    <>
      <AppCard>
        <AppText>연결됨 · OUR DAYS</AppText>
        <People people={pair.people} />
      </AppCard>
      <Field label="커플 애칭" value={nickname} update={name} maxLength={40} />
      <PickerField label="사귄 날짜" max={today} value={since} update={date} />
      {since > today && <AppText>오늘 또는 이전 날짜를 선택하세요.</AppText>}
      <Item
        label="내 공유 알림"
        selected={pair.notifications}
        toggle={(enabled) =>
          void act(async () => {
            await run("preferences", { enabled });
            toast.success("알림 설정이 저장되었습니다.");
          })
        }
      />
      <AppButton
        label="저장"
        onPress={
          busy || !nickname.trim() || since > today
            ? undefined
            : () =>
                void act(async () => {
                  await run("profile", {
                    nickname,
                    since,
                    revision: pair.revision,
                    show_dates: pair.show_dates,
                  });
                  toast.success("프로필이 저장되었습니다.");
                  close();
                })
        }
      />
      {confirm ? (
        <AppCard>
          <AppText>
            두 사람 모두 OUR DAYS, 공유 일정과 기록에 접근할 수 없고 공유 알림이
            종료됩니다. 개인 데이터는 유지되며 새로 연결해도 기존 공유 기록은
            복원되지 않습니다.
          </AppText>
          <AppButton
            label="연결 해제 확인"
            onPress={
              busy
                ? undefined
                : () =>
                    void act(async () => {
                      await run("disconnect");
                      close();
                    })
            }
          />
          <AppButton label="취소" onPress={() => ask(false)} />
        </AppCard>
      ) : (
        <Item
          label="커플 연결 해제"
          icon="user-minus"
          onPress={() => ask(true)}
        />
      )}
      {status}
    </>
  );
}
