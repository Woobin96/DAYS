import { useEffect, useState } from "react";
import { Modal, Pressable, View, useWindowDimensions } from "react-native";
import Feather from "@expo/vector-icons/Feather";
import {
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
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingVertical: 8,
        backgroundColor: tint + "22",
      }}
    >
      <Sprite id={id} size={96} pose={celebrate ? "HAPPY" : "IDLE"} />
      <View style={{ flex: 1, gap: 4 }}>
        <AppText
          variant="caption"
          style={{ color: colors.muted, letterSpacing: 1 }}
        >
          {id.toUpperCase()} · {kind}
        </AppText>
        <AppText variant="h2">{name ?? title}</AppText>
        <AppText>{personality}</AppText>
      </View>
    </Row>
  );
}
function Selection({ cancel }: { cancel?: () => void }) {
  const { value, saving, save, error, ready, conflict } = useFriends();
  const [selected, pick] = useState(value.character_id);
  const [keep, retain] = useState(false);
  const [celebrate, play] = useState(false);
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  useEffect(() => {
    if (!celebrate) return;
    const timer = setTimeout(() => play(false), 950);
    return () => clearTimeout(timer);
  }, [celebrate, selected]);
  const next = selected ? choose(value, selected, keep) : null;
  async function apply() {
    if (!next) return;
    if (selected === value.character_id || (await save(next))) cancel?.();
  }
  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 6 }}>
        {!cancel && (
          <AppText
            variant="large"
            style={{ letterSpacing: 1, color: colors.primary }}
          >
            DAYS FRIENDS
          </AppText>
        )}
        <AppText accessibilityRole="header" variant="h2">
          {width < 376
            ? "나의 하루를 함께할\n친구를 선택해요."
            : "나의 하루를 함께할 친구를 선택해요."}
        </AppText>
        <Hint>당신의 일정과 함께하는 작은 친구를 만나보세요.</Hint>
      </View>
      {selected && (
        <Summary
          id={selected}
          name={next?.character_custom_name ?? null}
          celebrate={celebrate}
        />
      )}
      <View style={{ gap: 8 }}>
        {[0, 3, 6].map((start) => (
          <Row key={start} style={{ gap: 8, alignItems: "stretch" }}>
            {ids.slice(start, start + 3).map((id) => {
              const chosen = id === selected;
              const [name, kind, personality] = friends[id];
              return (
                <Pressable
                  key={id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: chosen, disabled: saving }}
                  accessibilityLabel={name + " · " + kind + " · " + personality}
                  disabled={saving}
                  onPress={() => {
                    pick(id);
                    retain(false);
                    play(true);
                  }}
                  style={({ pressed }) => ({
                    flex: 1,
                    minWidth: 0,
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 3,
                    paddingVertical: 10,
                    paddingHorizontal: 3,
                    borderWidth: 2,
                    borderRadius: 16,
                    borderColor: chosen ? colors.primary : "transparent",
                    backgroundColor: chosen
                      ? colors.primary + "18"
                      : colors.surface,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Sprite
                    id={id}
                    size={width < 300 ? 32 : width < 360 ? 48 : 64}
                    animate={false}
                  />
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
      {value.character_custom_name && selected !== value.character_id && (
        <Item
          label={"기존 이름 ‘" + value.character_custom_name + "’ 유지"}
          selected={keep}
          toggle={retain}
        />
      )}
      {error && <Hint error>{error}</Hint>}
      {conflict && (
        <Hint error>먼저 MY에서 다른 기기의 변경 내용을 확인해 주세요.</Hint>
      )}
      <AppButton
        label={saving ? "저장 중…" : cancel ? "변경 완료" : "선택 완료"}
        onPress={
          selected && ready && !saving && !conflict
            ? () => void apply()
            : undefined
        }
      />
      <TextAction
        muted
        label={cancel ? "취소" : "건너뛰기"}
        onPress={
          saving
            ? undefined
            : (cancel ??
              (() => void save({ character_onboarding_completed: true })))
        }
      />
    </View>
  );
}
export function Onboarding() {
  const { onboarding, save, saving } = useFriends();
  if (!onboarding) return null;
  return (
    <Modal
      visible
      animationType="fade"
      onRequestClose={() => {
        if (!saving) void save({ character_onboarding_completed: true });
      }}
    >
      <AppScreen full>
        <Selection />
      </AppScreen>
    </Modal>
  );
}
export function FriendEntry({ open }: { open: () => void }) {
  const { value, id, status, pending, conflict } = useFriends();
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={open}>
      <AppCard>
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
export function FriendSettings({ lock }: { lock: (v: boolean) => void }) {
  const { value, status, saving, ready, save, conflict, error, retry } =
    useFriends();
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
  }, [retry]);
  useEffect(() => {
    if (conflict) {
      select(false);
      edit(false);
    }
  }, [conflict]);
  if (selecting) return <Selection cancel={() => select(false)} />;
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
      {error && <Hint error>{error}</Hint>}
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
