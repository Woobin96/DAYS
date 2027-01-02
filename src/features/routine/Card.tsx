import { weekOf, weekdays, weekdayOf } from "@/utils/dates";
import { Animated, Pressable, View } from "react-native";
import { useEffect, useState } from "react";
import { AppIconButton, AppText, Row, SectionHeader } from "@/components";
import { useTheme } from "@/theme";
import {
  stats,
  summary,
  type Indexed,
  type RecordRow,
} from "@/services/routine/model";
import { Sprite, useMotion } from "../friends/Sprite";
import { useFriends } from "../friends/Store";
import { useRoutine } from "./Store";

function Progress({
  percent,
  done,
  total,
  home,
}: ReturnType<typeof summary> & { home?: boolean }) {
  const { colors } = useTheme(),
    motion = useMotion();
  const [value] = useState(() => new Animated.Value(percent)),
    [number, set] = useState(percent);
  useEffect(() => {
    const id = value.addListener(({ value }) => set(Math.round(value)));
    const slide = Animated.timing(value, {
      toValue: percent,
      duration: motion ? 210 : 0,
      useNativeDriver: false,
    });
    slide.start();
    return () => {
      slide.stop();
      value.removeListener(id);
    };
  }, [percent, value, motion]);
  return (
    <View style={{ gap: 8 }}>
      <Row>
        <AppText style={{ flex: 1 }} variant={home ? "label" : "body"}>
          {home
            ? done + " / " + total + " 완료"
            : "오늘 " + total + "개 중 " + done + "개 완료"}
        </AppText>
        <AppText variant={home ? "h3" : "h2"} style={{ color: colors.primary }}>
          {number}%
        </AppText>
      </Row>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: percent }}
        style={{
          backgroundColor: colors.secondary,
          height: 4,
          borderRadius: 4,
        }}
      >
        <Animated.View
          style={{
            height: 4,
            borderRadius: 4,
            backgroundColor: colors.accent,
            width: value.interpolate({
              inputRange: [0, 100],
              outputRange: ["0%", "100%"],
            }),
          }}
        />
      </View>
    </View>
  );
}

export function Entry({ row, day }: { row: RecordRow; day: string }) {
  const { save, busy, today } = useRoutine(),
    { colors } = useTheme(),
    motion = useMotion();
  const { r, s, mine, partner, expected } = row,
    checked = mine === s.goal;
  const [scale] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!checked || !motion) return;
    const pop = Animated.sequence(
      [1.18, 1].map((toValue) =>
        Animated.timing(scale, {
          toValue,
          duration: 80,
          useNativeDriver: false,
        }),
      ),
    );
    pop.start();
    return () => {
      pop.stop();
      scale.setValue(1);
    };
  }, [checked, scale, motion]);
  const blocked =
    busy ||
    day > today ||
    !!r.archived_on ||
    (day === today && r.periods[0].paused);
  const change = (amount: number) =>
    blocked || amount < 0 || amount > s.goal
      ? undefined
      : () => void save("mark", r, { day, amount, expected });
  return (
    <View style={{ gap: 4 }}>
      <Row style={{ gap: 4, flexWrap: "wrap" }}>
        <View
          style={{
            flexGrow: 1,
            flexShrink: 1,
            flexBasis: 120,
            gap: 4,
            borderLeftWidth: 3,
            borderColor: colors[r.color],
            paddingLeft: 8,
          }}
        >
          <AppText variant="large">
            {r.icon} {r.title}
          </AppText>
          <AppText variant="caption" style={{ color: colors.muted }}>
            {[s.slot, r.category, mine + "/" + s.goal + "회"]
              .filter(Boolean)
              .join(" · ")}
          </AppText>
        </View>
        <Row style={{ gap: 0, marginLeft: "auto" }}>
          {s.goal > 1 && (
            <>
              <AppIconButton
                icon="minus"
                label={r.title + " 1회 감소"}
                onPress={change(mine - 1)}
              />
              <AppIconButton
                icon="plus"
                label={r.title + " 1회 증가"}
                onPress={change(mine + 1)}
              />
            </>
          )}
          <Animated.View style={{ transform: [{ scale }] }}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked, disabled: blocked }}
              accessibilityLabel={r.title + (checked ? " 완료 취소" : " 완료")}
              disabled={blocked}
              onPress={change(checked ? 0 : s.goal)}
              style={{
                height: 48,
                width: 48,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <View
                style={{
                  borderWidth: 2,
                  borderColor: checked ? colors.primary : colors.muted,
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  backgroundColor: checked ? colors.primary : colors.surface,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <AppText style={{ color: colors.onPrimary }}>
                  {checked ? "✓" : ""}
                </AppText>
              </View>
            </Pressable>
          </Animated.View>
        </Row>
      </Row>
      {!!r.pair_id && (
        <AppText
          variant="caption"
          style={{ color: row.done ? colors.primary : colors.muted }}
        >
          {row.done
            ? "함께 달성"
            : checked
              ? "나만 완료"
              : partner === s.goal
                ? "상대만 완료"
                : "둘 다 진행 중"}{" "}
          · 상대 {partner}/{s.goal}회
        </AppText>
      )}
    </View>
  );
}

export function routineProgress(
  list: Indexed[],
  today: string,
  shared = false,
) {
  const visible = list.filter((x) => !x.archived_on && (!shared || x.pair_id));
  const active = visible.filter((r) => !r.periods[0].paused);
  return { visible, active, s: summary(active, today) };
}

export function RoutineCard({
  home,
  shared = false,
  full = false,
}: {
  home?: ReturnType<typeof routineProgress>;
  shared?: boolean;
  full?: boolean;
}) {
  const { list, ready, today, preview, milestone, error, refresh, open } =
      useRoutine(),
    { colors } = useTheme(),
    { id } = useFriends();
  const { visible, active, s } = home ?? routineProgress(list, today, shared);
  const best = Math.max(0, ...active.map((r) => stats(r, today).current));
  return (
    <View
      style={
        home
          ? {
              gap: 8,
              ...(s.total
                ? {
                    padding: 16,
                    paddingTop: 8,
                    backgroundColor: colors.surface,
                    borderRadius: 16,
                  }
                : {}),
            }
          : {
              gap: 12,
              paddingVertical: 12,
              borderTopWidth: 1,
              borderColor: colors.border,
            }
      }
    >
      <Row>
        <View style={{ flex: 1 }}>
          <SectionHeader>
            {home
              ? "오늘의 루틴"
              : shared
                ? "우리의 ROUTINE"
                : "오늘의 ROUTINE"}
          </SectionHeader>
          {!!visible.length && (
            <AppText variant="caption" style={{ color: colors.muted }}>
              현재 가장 긴 연속 기록 {best}회
            </AppText>
          )}
        </View>
        {!full && (
          <AppIconButton
            label="전체 루틴 열기"
            icon="arrow-up-right"
            onPress={() => open(undefined, undefined, shared)}
          />
        )}
      </Row>
      {!!error && (
        <Row>
          <AppText style={{ flex: 1, color: colors.error }}>{error}</AppText>
          <AppIconButton
            label="루틴 다시 불러오기"
            icon="refresh-cw"
            onPress={refresh}
          />
        </Row>
      )}
      {!!milestone && (
        <Row>
          {id && <Sprite id={id} pose="COMPLETE" size={48} />}
          <AppText
            accessibilityLiveRegion="polite"
            style={{ flex: 1, color: colors.primary }}
          >
            {milestone}
          </AppText>
        </Row>
      )}
      {full && ready && !!active.length && (
        <View style={{ gap: 8, paddingVertical: 12 }}>
          <AppText variant="label" style={{ color: colors.textSecondary }}>
            이번 주 달성
          </AppText>
          <Row style={{ gap: 4 }}>
            {weekOf(today).map((day) => {
              const tally = summary(visible, day),
                future = day > today,
                done = tally.total > 0 && tally.done === tally.total;
              const label = future
                ? tally.total + "개 예정"
                : !tally.total
                  ? "예정 없음"
                  : tally.done + " / " + tally.total + " 완료";
              return (
                <View
                  key={day}
                  accessible
                  accessibilityLabel={day + " " + label}
                  style={{ flex: 1, alignItems: "center", gap: 8 }}
                >
                  <AppText
                    variant="caption"
                    style={{
                      color: day === today ? colors.primary : colors.muted,
                    }}
                  >
                    {weekdays[weekdayOf(day)]}
                  </AppText>
                  <View
                    style={{
                      minHeight: 32,
                      width: "100%",
                      maxWidth: 36,
                      borderRadius: 8,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: done
                        ? colors.text
                        : day === today
                          ? colors.selected
                          : colors.secondary,
                    }}
                  >
                    <AppText
                      variant="label"
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={{ color: done ? colors.background : colors.text }}
                    >
                      {done
                        ? "✓"
                        : future || !tally.total
                          ? "–"
                          : tally.done + "/" + tally.total}
                    </AppText>
                  </View>
                </View>
              );
            })}
          </Row>
        </View>
      )}
      {s.total ? (
        <>
          <Progress {...s} home={!!home} />
          {s.rows.map((row) => (
            <Entry key={row.r.id} day={today} row={row} />
          ))}
        </>
      ) : (
        !error && (
          <AppText style={{ color: colors.muted }}>
            {preview
              ? "로그인 후 루틴을 시작할 수 있어요."
              : !ready
                ? "루틴을 불러오는 중…"
                : visible.length
                  ? "오늘은 예정된 루틴이 없어요."
                  : shared
                    ? "둘이 함께할 작은 습관을 정해 보세요."
                    : home
                      ? "루틴을 추가하고 매일 기록해 보세요."
                      : "하루에 하나, 작은 습관부터 시작해 보세요."}
          </AppText>
        )
      )}
    </View>
  );
}
