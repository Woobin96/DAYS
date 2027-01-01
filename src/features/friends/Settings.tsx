import { Selection as PickMotion } from "@/components/Motion";
import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { useSession } from "../auth/Session";
import { SecretGrid, Totals } from "./Secrets";
import { secret, secrets } from "@/services/friends/registry";
import { type PropsWithChildren } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import Feather from "@expo/vector-icons/Feather";
import {
  LoadingIndicator,
  AppButton,
  AppCard,
  AppScreen,
  AppText,
  AppTextInput,
  Row,
} from "@/components";
import { useTheme } from "@/theme";
import { friends, ids, type FriendId } from "@/services/friends/registry";
import { choose, cleanName, fields } from "@/services/friends/preferences";
import { TextAction } from "../auth/Form";
import { Group, Item, Hint } from "../account/Parts";
import { useFriends } from "./Store";
import { Sprite } from "./Sprite";

const basicIds = ids.filter((id) => !secret(id));
function Summary({
  id,
  name,
  celebrate = false,
}: {
  id: FriendId;
  name: string | null;
  celebrate?: boolean;
}) {
  const { colors } = useTheme();
  const [title, kind, personality, tint] = friends[id];
  return (
    <Row
      style={{
        borderRadius: 16,
        paddingHorizontal: 16,
        paddingVertical: 20,
        backgroundColor: tint + "19",
      }}
    >
      <Sprite id={id} size={96} pose={celebrate ? "HAPPY" : "IDLE"} />
      <View style={{ flex: 1, gap: 4 }}>
        <AppText
          variant="caption"
          style={{ color: colors.muted, letterSpacing: 1 }}
        >
          {secret(id) ? secrets[id].rarity : "BASIC"} · {kind}
        </AppText>
        <AppText variant="h2">{name ?? title}</AppText>
        <AppText>{personality}</AppText>
      </View>
    </Row>
  );
}
function Selection({
  cancel,
  close,
}: {
  cancel?: () => void;
  close?: () => void;
}) {
  const router = useRouter();
  const {
    value,
    saving,
    save,
    error,
    ready,
    conflict,
    canUse,
    first,
    start,
    collection,
    offline,
    pending,
  } = useFriends();
  const [choice, pick] = useState<FriendId>();
  const [working, run] = useState(false);
  const [notice, notify] = useState("");
  const candidate = choice ?? value.character_id;
  const selected =
    candidate && (canUse(candidate) || (first && !secret(candidate)))
      ? candidate
      : null;
  async function toTasks() {
    if (cancel) close?.();
    else if (!(await save({ character_onboarding_completed: true }))) return;
    router.replace("/task");
  }
  const [keep, retain] = useState(false);
  const [celebrate, play] = useState(false);
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const columns = width / fontScale < 360 ? 2 : 3;
  useEffect(() => {
    if (!celebrate) return;
    const timer = setTimeout(() => play(false), 950);
    return () => clearTimeout(timer);
  }, [celebrate, selected]);
  const next = selected ? choose(value, selected, keep) : null;
  async function apply() {
    if (!next || working || !selected) return;
    if (first && !secret(selected)) {
      if (!collection.fresh || offline || pending) {
        notify("계정 동기화 후 첫 친구를 선택해 주세요.");
        return;
      }
      run(true);
      if (await start(selected, keep)) cancel?.();
      else
        notify("첫 친구를 저장하지 못했어요. 수집 기록을 다시 확인해 주세요.");
      run(false);
      return;
    }
    if (await save(next)) cancel?.();
  }
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 8 }}>
        {!cancel && (
          <AppText
            variant="large"
            style={{ letterSpacing: 1, color: colors.primary }}
          >
            DAYS FRIENDS
          </AppText>
        )}
        <AppText accessibilityRole="header" variant="h2">
          함께할 친구를 골라 보세요
        </AppText>
      </View>
      <Totals />
      {first && (
        <Hint>
          처음 선택한 한 명만 보유해요. 나머지 친구는 출석으로 만나요.
        </Hint>
      )}
      {!!notice && <Hint>{notice}</Hint>}
      {selected && (
        <Summary
          id={selected}
          name={next?.character_custom_name ?? null}
          celebrate={celebrate}
        />
      )}
      <View style={{ gap: 8 }}>
        {Array.from(
          { length: Math.ceil(basicIds.length / columns) },
          (_, i) => i * columns,
        ).map((start) => (
          <Row key={start} style={{ gap: 8, alignItems: "stretch" }}>
            {basicIds.slice(start, start + columns).map((id) => {
              const owned = canUse(id);
              const locked = !first && !owned;
              const status =
                !collection.data && !collection.preview
                  ? "확인 중"
                  : locked
                    ? "미획득"
                    : !owned
                      ? "첫 친구 후보"
                      : value.character_id === id
                        ? "함께하는 중"
                        : "보유";
              const chosen = id === selected;
              const [name, kind, personality] = friends[id];
              return (
                <Pressable
                  key={id}
                  accessibilityRole={locked ? "button" : "radio"}
                  accessibilityState={{ checked: chosen, disabled: saving }}
                  accessibilityLabel={
                    name + " · " + kind + " · " + personality + " · " + status
                  }
                  disabled={saving}
                  onPress={() => {
                    if (locked) {
                      notify(
                        collection.data
                          ? "누적 출석 7일마다 아직 만나지 못한 기본 친구 중 한 명을 랜덤으로 만날 수 있어요."
                          : "수집 기록을 확인해 주세요.",
                      );
                      return;
                    }
                    notify("");
                    pick(id);
                    retain(false);
                    play(true);
                  }}
                  style={({ pressed }) => ({
                    flex: 1,
                    minWidth: 0,
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 4,
                    paddingVertical: 16,
                    paddingHorizontal: 4,
                    borderWidth: 1,
                    borderRadius: 16,
                    borderColor: chosen ? colors.primary : "transparent",
                    backgroundColor: chosen ? colors.paper : "transparent",
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <PickMotion
                    active={chosen}
                    style={{ opacity: locked ? 0.6 : 1 }}
                  >
                    <Sprite
                      id={id}
                      size={width < 300 ? 32 : width < 360 ? 48 : 64}
                      animate={false}
                    />
                  </PickMotion>
                  <AppText
                    variant="large"
                    style={{ color: chosen ? colors.primary : colors.text }}
                  >
                    {name}
                  </AppText>
                  <AppText
                    variant="caption"
                    style={{ textAlign: "center", color: colors.muted }}
                  >
                    {width < 390
                      ? personality.replace(/ (\S+)$/, "\n$1")
                      : personality}
                  </AppText>
                  <AppText variant="caption">
                    {kind} · {status}
                  </AppText>
                  {locked && (
                    <Feather name="lock" size={14} color={colors.muted} />
                  )}
                  {chosen && (
                    <View style={{ position: "absolute", right: 5, top: 5 }}>
                      <Feather
                        name="check-circle"
                        size={17}
                        color={colors.primary}
                      />
                    </View>
                  )}
                </Pressable>
              );
            })}
          </Row>
        ))}
      </View>
      <SecretGrid
        taskLabel={cancel ? "할 일 확인하기" : "건너뛰고 할 일 확인하기"}
        selected={selected}
        pick={(id) => {
          pick(id);
          retain(false);
          play(true);
        }}
        size={width < 300 ? 32 : width < 360 ? 48 : 64}
        toTasks={() => void toTasks()}
      />
      {value.character_custom_name && selected !== value.character_id && (
        <Item
          label={"기존 이름 ‘" + value.character_custom_name + "’ 유지"}
          selected={keep}
          toggle={retain}
        />
      )}
      {!!error && <Hint error>{error}</Hint>}
      {conflict && (
        <Hint error>먼저 MY에서 다른 기기의 변경 내용을 확인해 주세요.</Hint>
      )}
      <AppButton
        label={saving ? "저장 중…" : cancel ? "변경 완료" : "선택 완료"}
        onPress={
          selected && !working && ready && !saving && !conflict
            ? () => void apply()
            : undefined
        }
      />
      <TextAction
        muted
        label={cancel ? "취소" : "건너뛰기"}
        onPress={
          saving || working
            ? undefined
            : (cancel ??
              (() => void save({ character_onboarding_completed: true })))
        }
      />
    </View>
  );
}
export function Onboarding({ children }: PropsWithChildren) {
  const { entry, retry, conflict, save, saving } = useFriends();
  const { logout } = useSession();
  if (entry === "loading") return <LoadingIndicator />;
  if (entry === "retry")
    return (
      <AppScreen full>
        <AppText variant="h2">DAYS FRIENDS</AppText>
        <Hint error>
          계정의 친구 설정을 확인하지 못했어요. 연결을 확인하고 다시 시도해
          주세요.
        </Hint>
        <AppButton label="다시 시도" onPress={retry} />
        <TextAction label="로그아웃" onPress={() => void logout()} />
      </AppScreen>
    );
  if (entry === "choose")
    return (
      <AppScreen full>
        {conflict ? (
          <AppCard>
            <AppText>
              다른 기기에서 설정이 바뀌었어요. 계정 설정을 불러온 뒤 선택해
              주세요.
            </AppText>
            <AppButton
              label="계정 설정 사용"
              onPress={saving ? undefined : () => void save({}, "server")}
            />
          </AppCard>
        ) : (
          <Selection />
        )}
      </AppScreen>
    );
  return children;
}
export function FriendEntry({ open }: { open: () => void }) {
  const { value, id, status, pending, conflict } = useFriends();
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={open}>
      <AppCard style={{ backgroundColor: colors.paper }}>
        <Row>
          {id && <Sprite id={id} animate={false} />}
          <View style={{ flex: 1, gap: 4 }}>
            <AppText variant="h3">DAYS FRIENDS</AppText>
            <Hint>
              {id
                ? (value.character_custom_name ?? friends[id][0]) +
                  " · " +
                  friends[id][2]
                : "하루를 함께하는 작은 친구"}
            </Hint>
            {(pending || conflict) && (
              <Hint error>
                {conflict ? "다른 기기와 설정이 달라요." : status}
              </Hint>
            )}
          </View>
          <Feather name="chevron-right" size={20} color={colors.muted} />
        </Row>
      </AppCard>
    </Pressable>
  );
}
export function FriendSettings({
  lock,
  close,
}: {
  lock: (v: boolean) => void;
  close: () => void;
}) {
  const {
    value,
    status,
    saving,
    ready,
    save,
    conflict,
    error,
    retry,
    collection,
    unverified,
  } = useFriends();
  const id = value.character_id;
  const [selecting, select] = useState(false);
  const [editing, edit] = useState(false);
  const [name, input] = useState("");
  const valid = cleanName(name);
  const disabled = saving || !ready || !!conflict;
  useEffect(() => {
    lock(saving);
    return () => lock(false);
  }, [lock, saving]);
  useEffect(() => {
    retry();
    collection.refresh();
  }, [retry, collection.refresh]);
  useEffect(() => {
    if (conflict) {
      select(false);
      edit(false);
    }
  }, [conflict]);
  if (selecting)
    return <Selection close={close} cancel={() => select(false)} />;
  async function rename(custom: string | null) {
    if (await save({ character_custom_name: custom })) edit(false);
  }
  return (
    <>
      {id ? (
        <Summary id={id} name={value.character_custom_name} />
      ) : (
        <Hint>하루를 함께하는 작은 친구를 만나보세요.</Hint>
      )}
      <Totals />
      {unverified && <Hint>선택한 친구의 획득 기록을 확인 중이에요.</Hint>}
      {conflict ? (
        <AppCard>
          <AppText variant="h3">다른 기기에서도 설정을 변경했어요.</AppText>
          <Hint>
            유지할 설정을 선택하세요. 선택한 설정이 계정 전체에 적용돼요.
          </Hint>
          <AppButton
            label="이 기기의 설정 유지"
            onPress={
              saving ? undefined : () => void save(fields(value), "local")
            }
          />
          <TextAction
            label="계정에 저장된 설정 사용"
            onPress={saving ? undefined : () => void save({}, "server")}
          />
        </AppCard>
      ) : (
        <View>
          <Hint>
            {saving ? "기기에 저장 중…" : status || "계정 설정 확인 중…"}
          </Hint>
          {status.includes("실패") || status.includes("못했") ? (
            <TextAction label="다시 동기화" onPress={retry} />
          ) : null}
        </View>
      )}
      {!!error && <Hint error>{error}</Hint>}
      <AppButton
        label={id ? "캐릭터 변경" : "친구 선택"}
        onPress={disabled ? undefined : () => select(true)}
      />
      {id && (
        <>
          {editing ? (
            <AppCard>
              <AppText variant="h3">이름 변경</AppText>
              <AppTextInput
                accessibilityLabel="친구 이름"
                value={name}
                onChangeText={input}
                placeholder={friends[id][0]}
                editable={!disabled}
              />
              <Hint error={!valid}>
                {valid
                  ? "이름 미리보기 · " + valid
                  : "공백과 줄바꿈을 제외하고 1~12자로 입력해 주세요."}
              </Hint>
              <AppButton
                label="이름 저장"
                onPress={
                  disabled || !valid ? undefined : () => void rename(valid)
                }
              />
              <TextAction
                label={"기본 이름 ‘" + friends[id][0] + "’ 복원"}
                onPress={disabled ? undefined : () => void rename(null)}
              />
              <TextAction
                muted
                label="취소"
                onPress={saving ? undefined : () => edit(false)}
              />
            </AppCard>
          ) : (
            <Item
              label="이름 변경"
              value={value.character_custom_name ?? friends[id][0]}
              onPress={
                disabled
                  ? undefined
                  : () => {
                      input(value.character_custom_name ?? friends[id][0]);
                      edit(true);
                    }
              }
            />
          )}
          <Group title="표시 설정">
            <Item
              label="캐릭터 표시"
              selected={value.character_enabled}
              muted={disabled}
              toggle={(v) => void save({ character_enabled: v })}
            />
            <Item
              label="애니메이션 사용"
              selected={value.character_animation_enabled}
              muted={disabled || !value.character_enabled}
              toggle={(v) => void save({ character_animation_enabled: v })}
            />
            <Item
              label="위젯 캐릭터 표시"
              selected={value.character_widget_enabled}
              muted={disabled || !value.character_enabled}
              toggle={(v) => void save({ character_widget_enabled: v })}
            />
          </Group>
        </>
      )}
    </>
  );
}
