import { AppModal } from "@/components/Motion";
import { useEffect, useRef, useState } from "react";
import { Image, Platform, Pressable, View } from "react-native";
import Feather from "@expo/vector-icons/Feather";
import { AppButton, AppCard, AppScreen, AppText, Row } from "@/components";
import { useTheme } from "@/theme";
import {
  friends,
  type FriendId,
  secret,
  secretIds,
  secrets,
  type SecretId,
} from "@/services/friends/registry";
import {
  announcement,
  nextFriend,
  progress,
} from "@/services/friends/collection";
import { choose } from "@/services/friends/preferences";
import { TextAction } from "../auth/Form";
import { Hint } from "../account/Parts";
import { useFriends } from "./Store";
import { Sprite, useMotion } from "./Sprite";
import { masks, sprites } from "./assets";

function Mask({ id, size }: { id: FriendId; size: number }) {
  const { colors } = useTheme();
  return (
    <Image
      source={secret(id) ? masks[id] : sprites[id].static}
      accessible={false}
      fadeDuration={0}
      style={[
        { width: size, height: size, tintColor: colors.muted },
        Platform.OS === "web"
          ? ({ imageRendering: "pixelated" } as object)
          : null,
      ]}
    />
  );
}
export function Totals() {
  const {
    collection: { data, failed, refresh, preview, fresh },
  } = useFriends();
  const { colors } = useTheme();
  const count = data?.admin ? 3 : data?.awards.length;
  const basic = data?.admin ? 9 : data?.basic.length;
  const done = basic === 9;
  const progress = data ? (done ? 7 : data.days % 7) : 0;
  return (
    <View style={{ gap: 12 }}>
      <Row style={{ flexWrap: "wrap", justifyContent: "space-between" }}>
        <AppText variant="large">
          수집한 친구{" "}
          <AppText variant="large" style={{ color: colors.primary }}>
            {count === undefined || basic === undefined ? "–" : basic + count} /
            12
          </AppText>
        </AppText>
        <Hint>
          기본 {basic ?? "–"} / 9 · 히든 {count ?? "–"} / 3
        </Hint>
      </Row>
      {!preview && (
        <View
          style={{
            paddingVertical: 12,
            borderTopWidth: 1,
            borderColor: colors.border,
          }}
        >
          <View style={{ gap: 12 }}>
            <AppText variant="h3">
              {data ? "누적 출석 " + data.days + "일" : "출석 확인 중"}
            </AppText>
            <Hint>
              {fresh && data
                ? "오늘 출석 완료 · " + data.date + " (한국 시간)"
                : "출석 확인 대기 중"}
            </Hint>
            {data && (
              <>
                <Row style={{ gap: 4 }}>
                  {Array.from({ length: 7 }, (_, i) => (
                    <View
                      key={i}
                      style={{
                        flex: 1,
                        alignItems: "center",
                        paddingVertical: 8,
                        borderRadius: 8,
                        backgroundColor:
                          i < progress ? colors.text : colors.secondary,
                      }}
                    >
                      <Feather
                        name={
                          i === 6 ? "gift" : i < progress ? "check" : "circle"
                        }
                        size={15}
                        color={i < progress ? colors.background : colors.muted}
                      />
                    </View>
                  ))}
                </Row>
                <AppText>
                  {done
                    ? "모든 기본 친구를 만났어요!"
                    : !basic && data.days >= 7
                      ? "첫 친구를 선택하면 기다리는 보상을 받아요."
                      : "누적 보상 " +
                        progress +
                        "/7 · 다음 친구까지 " +
                        (7 - progress) +
                        "일"}
                </AppText>
                {data.basic[0]?.source === "LEGACY" && (
                  <Hint>
                    기존에 함께하던 친구는 계속 보유해요. 다른 기본 친구는 이제
                    누적 출석 7일마다 무작위로 한 명씩 만나요.
                  </Hint>
                )}
                {data.admin && (
                  <Hint>
                    이용 권한이 있는 친구는 직접 획득한 기록과 구분해 표시돼요.
                  </Hint>
                )}
              </>
            )}
          </View>
        </View>
      )}
      {failed && (
        <TextAction
          label="수집 기록을 불러오지 못했어요 · 다시 시도"
          onPress={refresh}
        />
      )}
    </View>
  );
}
function Meter({ current, target }: { current?: number; target: number }) {
  const { colors } = useTheme();
  const done = progress(current, target);
  return (
    <View
      style={{
        alignSelf: "stretch",
        height: 5,
        borderRadius: 4,
        overflow: "hidden",
        backgroundColor: colors.border,
      }}
    >
      {done !== null && (
        <View
          style={{
            height: 5,
            width: `${(100 * done) / target}%`,
            backgroundColor: colors.primary,
          }}
        />
      )}
    </View>
  );
}
export function SecretGrid({
  selected,
  pick,
  size,
  toTasks,
  taskLabel,
}: {
  taskLabel: string;
  selected: string | null;
  pick: (id: SecretId) => void;
  size: number;
  toTasks: () => void;
}) {
  const {
    collection: { data, preview },
    canUse,
    saving,
  } = useFriends();
  const { colors } = useTheme();
  const count = preview ? 0 : data?.count;
  const [hint, set] = useState<SecretId>();
  const target = hint && secrets[hint].threshold;
  return (
    <View style={{ gap: 10 }}>
      <AppText
        variant="large"
        accessibilityRole="header"
        style={{ letterSpacing: 1 }}
      >
        SECRET FRIENDS
      </AppText>
      <Row style={{ gap: 8, alignItems: "stretch" }}>
        {secretIds.map((id) => {
          const { threshold, rarity } = secrets[id];
          const unlocked = canUse(id);
          const active = unlocked ? selected === id : hint === id;
          const label = (progress(count, threshold) ?? "–") + " / " + threshold;
          return (
            <Pressable
              key={id}
              disabled={saving}
              accessibilityRole={unlocked ? "radio" : "button"}
              accessibilityState={
                unlocked ? { checked: active } : { expanded: active }
              }
              accessibilityLabel={
                unlocked
                  ? friends[id][0] + " · " + rarity
                  : rarity +
                    " 잠긴 친구 · 할 일 " +
                    threshold +
                    "회 완료 · " +
                    label
              }
              onPress={() => {
                if (unlocked) {
                  set(undefined);
                  pick(id);
                } else set(active ? undefined : id);
              }}
              style={({ pressed }) => ({
                flex: 1,
                minWidth: 0,
                paddingHorizontal: 5,
                paddingVertical: 12,
                gap: 5,
                alignItems: "center",
                borderRadius: 16,
                borderWidth: 2,
                borderColor: active ? colors.primary : "transparent",
                backgroundColor: active
                  ? colors.primary + "12"
                  : colors.surface,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <View style={{ alignItems: "center" }}>
                {unlocked ? (
                  <Sprite id={id} size={size} animate={false} />
                ) : (
                  <Mask id={id} size={size} />
                )}
                {!unlocked && (
                  <View
                    style={{
                      position: "absolute",
                      bottom: 0,
                      right: 0,
                      backgroundColor: colors.secondary,
                      borderRadius: 14,
                      padding: 5,
                    }}
                  >
                    <Feather name="lock" size={14} color={colors.text} />
                  </View>
                )}
              </View>
              <AppText variant="large">
                {unlocked ? friends[id][0] : "???"}
              </AppText>
              <AppText
                variant="caption"
                style={{
                  textAlign: "center",
                  color: unlocked ? colors.primary : colors.muted,
                }}
              >
                {rarity}
              </AppText>
              {unlocked ? (
                <Hint>획득 완료</Hint>
              ) : (
                <>
                  <AppText variant="caption" style={{ textAlign: "center" }}>
                    할 일 {threshold}회
                  </AppText>
                  <Meter current={count} target={threshold} />
                  <AppText variant="caption">{label}</AppText>
                </>
              )}
            </Pressable>
          );
        })}
      </Row>
      {hint && target && !canUse(hint) && (
        <AppCard>
          <AppText variant="h3" accessibilityLiveRegion="polite">
            아직 만나지 못한 친구예요!
          </AppText>
          <AppText>할 일을 {target}개 완료하면 새로운 친구가 찾아와요.</AppText>
          <Hint>
            현재 진행률 {progress(count, target) ?? "–"} / {target}
          </Hint>
          <TextAction
            label={taskLabel}
            onPress={saving ? undefined : toTasks}
          />
        </AppCard>
      )}
    </View>
  );
}
export function TaskGoal({ pending }: { pending: boolean }) {
  const {
    collection: { data, failed, refresh, preview },
    offline,
  } = useFriends();
  const { colors } = useTheme();
  if (preview) return null;
  if (!data)
    return failed ? (
      <TextAction label="친구 수집 기록 다시 확인" onPress={refresh} />
    ) : null;
  const id = nextFriend(data);
  if (!id) return <Hint>히든 친구를 모두 만났어요 · 3 / 3</Hint>;
  const target = secrets[id].threshold;
  return (
    <View style={{ marginTop: 12, gap: 6 }}>
      <Row style={{ flexWrap: "wrap", justifyContent: "space-between" }}>
        <AppText variant="caption">
          새로운 친구까지 {target - data.count}개 남았어요!
        </AppText>
        <AppText variant="caption" style={{ color: colors.primary }}>
          {data.count} / {target}
        </AppText>
      </Row>
      <Meter current={data.count} target={target} />
      {pending ? (
        <Hint>완료 확인 대기 중 · 서버 확인 후 반영돼요.</Hint>
      ) : failed ? (
        <TextAction label="마지막 확인 기록 · 다시 동기화" onPress={refresh} />
      ) : offline ? (
        <Hint>마지막으로 확인한 기록이에요.</Hint>
      ) : null}
    </View>
  );
}

export function RewardHost() {
  const { collection, active, offline, conflict } = useFriends();
  const [deferred, defer] = useState(false);
  const id = announcement(collection.data);
  if (!id || !active || !collection.fresh || offline || conflict || deferred)
    return null;
  return <Reward key={id} id={id} defer={() => defer(true)} />;
}
function Reward({ id, defer }: { id: FriendId; defer: () => void }) {
  const { collection, value, save, saving } = useFriends();
  const { colors } = useTheme();
  const basic = !secret(id);
  const { rarity, message, threshold } = secret(id)
    ? secrets[id]
    : {
        rarity: "출석 완료 · BASIC",
        message: friends[id][2],
        threshold: collection.data?.basic.find((a) => a.id === id)?.step,
      };
  const [phase, setPhase] = useState(0);
  const [name, kind, , tint] = friends[id];
  const motion = useMotion();
  const [reveal, show] = useState(false);
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  const lock = useRef(false);
  const animate = value.character_animation_enabled && motion;
  useEffect(() => {
    if (animate === undefined || reveal) return;
    if (!animate) {
      show(true);
      return;
    }
    const timers = [setTimeout(() => show(true), basic ? 1550 : 550)];
    if (basic)
      timers.push(
        setTimeout(() => setPhase(1), 500),
        setTimeout(() => setPhase(2), 950),
      );
    return () => timers.forEach(clearTimeout);
  }, [animate, reveal, basic]);
  async function finish(equip: boolean) {
    if (lock.current || saving) return;
    lock.current = true;
    wait(true);
    fail(false);
    try {
      if (
        equip &&
        !(await save({ ...choose(value, id, false), character_enabled: true }))
      )
        throw Error("save");
      await collection.acknowledge(id);
    } catch {
      fail(true);
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <AppModal
      visible
      animationType="none"
      onRequestClose={() => (reveal ? void finish(false) : show(true))}
    >
      <AppScreen full>
        <View style={{ flex: 1, justifyContent: "center", gap: 20 }}>
          <View style={{ alignItems: "center", gap: 12 }}>
            <AppText
              variant="h2"
              accessibilityRole="header"
              style={{ color: colors.primary, letterSpacing: 2 }}
            >
              NEW FRIEND!
            </AppText>
            <AppText variant="large">{rarity}</AppText>
            {basic && reveal && (
              <Hint>
                새로운 친구가 찾아왔어요! · 기본{" "}
                {collection.data?.admin ? 9 : collection.data?.basic.length}/9
              </Hint>
            )}
            <View
              style={{
                width: 184,
                height: 184,
                borderRadius: 92,
                backgroundColor: reveal ? tint + "36" : colors.secondary,
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              {reveal ? (
                <Sprite id={id} pose="COMPLETE" size={144} />
              ) : basic && phase < 2 ? (
                <Feather
                  name={phase ? "package" : "gift"}
                  color={colors.primary}
                  size={phase ? 92 : 76}
                />
              ) : (
                <Mask id={id} size={144} />
              )}
            </View>
            {reveal && (
              <>
                <AppText variant="h1" accessibilityLiveRegion="polite">
                  {name}
                </AppText>
                <Hint>
                  {kind} ·{" "}
                  {basic
                    ? "누적 출석 " + threshold + "일"
                    : "할 일 " + threshold + "개 완료"}
                </Hint>
                <AppText variant="large" style={{ textAlign: "center" }}>
                  {message}
                </AppText>
              </>
            )}
          </View>
          {error && (
            <View>
              <Hint error>
                확인 상태를 동기화하지 못했어요. 획득한 친구는 유지돼요.
              </Hint>
              <TextAction label="다음 접속 때 다시 확인" onPress={defer} />
            </View>
          )}
          {reveal ? (
            <View>
              <AppButton
                label="지금 함께하기"
                onPress={busy || saving ? undefined : () => void finish(true)}
              />
              <TextAction
                label={basic ? "나중에 선택하기" : "나중에"}
                muted
                onPress={busy || saving ? undefined : () => void finish(false)}
              />
            </View>
          ) : (
            <TextAction label="연출 건너뛰기" onPress={() => show(true)} />
          )}
        </View>
      </AppScreen>
    </AppModal>
  );
}
