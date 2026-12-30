import { Pressable, View } from "react-native";
import { useState } from "react";
import {
  AppButton,
  AppCard,
  AppChip,
  AppHeader,
  AppIconButton,
  AppScreen,
  AppSwitch,
  AppText,
  Row,
  SectionHeader,
} from "@/components";
import { useTheme } from "@/theme";
import { stats, summary, type Indexed } from "@/services/routine/model";
import { dateLabel, weekdays } from "@/utils/dates";
import { monthDays, advance } from "@/services/calendar/dates";
import { useRoutine } from "./Store";
import { RoutineCard, Entry } from "./Card";
import { Editor } from "./Editor";

export function RoutineTabs() {
  const { active, setActive, select } = useRoutine(),
    { colors } = useTheme();
  return (
    <Row
      style={{
        padding: 4,
        gap: 4,
        borderRadius: 16,
        backgroundColor: colors.secondary,
      }}
    >
      {["TASK", "ROUTINE"].map((label, i) => {
        const selected = active === !!i;
        return (
          <Pressable
            key={label}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              select({});
              setActive(!!i);
            }}
            style={{
              flex: 1,
              minHeight: 48,
              borderRadius: 12,
              backgroundColor: selected ? colors.surface : colors.secondary,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <AppText
              variant="large"
              style={{ color: selected ? colors.primary : colors.muted }}
            >
              {label}
            </AppText>
          </Pressable>
        );
      })}
    </Row>
  );
}
function Heatmap() {
  const { list, today, focus, select } = useRoutine(),
    { colors } = useTheme();
  const day = focus.day ?? today,
    month = day.slice(0, 7);
  const choices = focus.shared ? list.filter((r) => r.pair_id) : list;
  const filtered = focus.id
    ? choices.filter((r) => r.id === focus.id)
    : choices;
  const data = summary(filtered, day);
  const choose = (day: string) => select({ ...focus, day });
  const go = (n: number) => choose(advance(day, "month", n));
  return (
    <AppCard>
      <SectionHeader>달성 기록</SectionHeader>
      <Row style={{ flexWrap: "wrap", gap: 4 }}>
        <AppChip
          label="전체"
          selected={!focus.id}
          onPress={() => select({ day, shared: focus.shared })}
        />
        {choices.map((r) => (
          <AppChip
            key={r.id}
            label={r.icon + " " + r.title}
            selected={focus.id === r.id}
            onPress={() => select({ id: r.id, day, shared: focus.shared })}
          />
        ))}
      </Row>
      <Row style={{ justifyContent: "space-between" }}>
        <AppIconButton
          icon="chevron-left"
          label="이전 달"
          onPress={month > "0001-01" ? () => go(-1) : undefined}
        />
        <AppText variant="large">{month.replace("-", "년 ")}월</AppText>
        <AppIconButton
          icon="chevron-right"
          label="다음 달"
          onPress={month < today.slice(0, 7) ? () => go(1) : undefined}
        />
      </Row>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {weekdays.map((w) => (
          <AppText
            key={w}
            variant="caption"
            style={{
              textAlign: "center",
              width: "14.285%",
              color: colors.muted,
            }}
          >
            {w}
          </AppText>
        ))}
        {monthDays(day).map((d) => {
          if (!d.startsWith(month))
            return <View key={d} style={{ width: "14.285%" }} />;
          const { total, percent } = summary(filtered, d),
            planned = total > 0 && d <= today;
          const label =
            d > today ? "미래" : !planned ? "예정 없음" : percent + "%";
          const complete = planned && percent === 100;
          return (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityLabel={dateLabel(d, true) + " " + label}
              accessibilityState={{ selected: day === d }}
              disabled={d > today}
              onPress={() => choose(d)}
              style={{ width: "14.285%", minHeight: 48, padding: 2 }}
            >
              <View
                style={{
                  flex: 1,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 8,
                  borderWidth: 2,
                  borderColor: day === d ? colors.text : colors.surface,
                  backgroundColor: complete
                    ? colors.primary
                    : !planned
                      ? colors.surface
                      : percent
                        ? colors.primary + (percent < 50 ? "35" : "64")
                        : colors.secondary,
                }}
              >
                <AppText
                  variant="caption"
                  style={{
                    color: complete
                      ? colors.onPrimary
                      : planned
                        ? colors.text
                        : colors.muted,
                  }}
                >
                  {Number(d.slice(-2))}
                </AppText>
                <AppText
                  variant="caption"
                  style={{ color: complete ? colors.onPrimary : colors.text }}
                >
                  {complete ? "✓" : !planned ? "–" : percent ? "◐" : "○"}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </View>
      <AppText variant="caption" style={{ color: colors.muted }}>
        – 예정 없음{"\u3000"}○ 미달성{"\u3000"}◐ 부분 달성{"\u3000"}✓ 달성
      </AppText>
      <Row>
        <View style={{ flex: 1 }}>
          <AppText variant="large">{dateLabel(day, true)}</AppText>
          <AppText>
            {data.total
              ? data.done + " / " + data.total + "개 · " + data.percent + "%"
              : "예정된 루틴 없음"}
          </AppText>
        </View>
        <AppChip
          label="오늘"
          selected={day === today}
          onPress={() => select({ ...focus, day: undefined })}
        />
      </Row>
      {data.rows.map((row) => (
        <Entry key={row.r.id} row={row} day={day} />
      ))}
    </AppCard>
  );
}
function Detail({ r, edit }: { r: Indexed; edit: () => void }) {
  const { user, today, busy, save, select } = useRoutine(),
    { colors } = useTheme();
  const { current, best, total, week, month } = stats(r, today),
    rule = r.periods[0],
    owner = r.owner_id === user;
  const [confirm, ask] = useState(false);
  const rate = (n: number | null) => (n === null ? "–" : n + "%");
  return (
    <AppCard>
      <Row>
        <View style={{ flex: 1, gap: 4 }}>
          <AppText variant="h3">
            {r.icon} {r.title}
          </AppText>
          <AppText style={{ color: colors[r.color] }}>
            {r.pair_id ? "공동 · " : ""}
            {r.category} ·{" "}
            {r.archived_on
              ? "보관 중"
              : rule.paused
                ? "일시 중지"
                : rule.days.map((d) => weekdays[d]).join("")}{" "}
            · {rule.goal}회 {rule.slot}
          </AppText>
          <AppText variant="caption" style={{ color: colors.muted }}>
            {rule.start_day} ~ {rule.end_day ?? "계속"}
            {rule.effective > today ? " · 내일부터 변경" : ""}
          </AppText>
        </View>
        {owner && !r.archived_on && (
          <AppIconButton
            icon="edit-2"
            label={r.title + " 수정"}
            onPress={edit}
          />
        )}
      </Row>
      {!!r.note && <AppText>{r.note}</AppText>}
      <View
        style={{
          gap: 8,
          padding: 12,
          borderRadius: 12,
          backgroundColor: colors.secondary,
        }}
      >
        <AppText>
          연속 {current}회 · 최장 {best}회 · 누적 {total}회
        </AppText>
        <AppText>
          이번 주 {rate(week)}{"\u3000"}이번 달 {rate(month)}
        </AppText>
      </View>
      {!r.archived_on && (
        <Row>
          <AppText style={{ flex: 1 }}>내 루틴 알림</AppText>
          <AppSwitch
            value={r.remind}
            disabled={busy}
            accessibilityLabel={r.title + " 알림"}
            onValueChange={(remind) => void save("subscribe", r, { remind })}
          />
        </Row>
      )}
      {owner && (
        <Row style={{ flexWrap: "wrap", gap: 8 }}>
          {!r.archived_on && (
            <AppChip
              selected={false}
              label={rule.paused ? "재개" : "일시 중지"}
              onPress={
                busy
                  ? undefined
                  : () => void save(rule.paused ? "resume" : "pause", r)
              }
            />
          )}
          <AppChip
            selected={false}
            label={r.archived_on ? "복원" : "보관"}
            onPress={
              busy
                ? undefined
                : () => void save(r.archived_on ? "restore" : "archive", r)
            }
          />
          <AppChip
            selected={confirm}
            label="삭제"
            onPress={() => ask(!confirm)}
          />
        </Row>
      )}
      {owner && confirm && (
        <>
          <AppText style={{ color: colors.error }}>
            이 루틴과 {r.pair_id ? "두 사람의 " : ""}모든 수행 기록이 영구
            삭제돼요. 기록을 남기려면 보관해 주세요.
          </AppText>
          <AppButton
            label="기록까지 영구 삭제"
            onPress={
              busy
                ? undefined
                : async () => {
                    if (await save("delete", r, { confirm: "delete-history" }))
                      select({});
                  }
            }
          />
          <AppChip label="취소" selected={false} onPress={() => ask(false)} />
        </>
      )}
    </AppCard>
  );
}
export function RoutineScreen() {
  const { pairId } = useRoutine();
  return <Dashboard key={pairId ?? "solo"} />;
}
function Dashboard() {
  const { list, ready, pairId, focus, refresh, busy, select } = useRoutine();
  const [editor, edit] = useState<{ item?: Indexed }>();
  const [archived, archive] = useState(false);
  const show = list.filter(
    (r) => !!r.archived_on === archived && (!focus.shared || r.pair_id),
  );
  return (
    <AppScreen onRefresh={busy ? undefined : () => void refresh()}>
      <RoutineTabs />
      <AppHeader
        title="ROUTINE"
        right={
          <AppIconButton
            icon="refresh-cw"
            label="새로고침"
            onPress={busy ? undefined : () => void refresh()}
          />
        }
      />
      {focus.shared && (
        <AppChip
          label="공동 루틴 보기 · 전체로 전환"
          selected
          onPress={() => select({})}
        />
      )}
      <RoutineCard full shared={focus.shared} />
      <AppButton
        label="새 루틴 만들기"
        onPress={!ready || busy ? undefined : () => edit({})}
      />
      {ready && !!list.length && (
        <>
          <Heatmap />
          <Row>
            <View style={{ flex: 1 }}>
              <SectionHeader>{archived ? "보관함" : "루틴 관리"}</SectionHeader>
            </View>
            <AppChip
              label={archived ? "목록으로" : "보관함"}
              selected={archived}
              onPress={() => archive(!archived)}
            />
          </Row>
          {show.map((r) => (
            <Detail key={r.id} r={r} edit={() => edit({ item: r })} />
          ))}
          {!show.length && <AppText>이 목록에 루틴이 없어요.</AppText>}
        </>
      )}
      {editor &&
        (!editor.item?.pair_id ||
          (editor.item.pair_id === pairId &&
            list.some((r) => r.id === editor.item?.id))) && (
          <Editor
            key={pairId ?? "solo"}
            item={editor.item}
            shared={
              !!pairId && (editor.item ? !!editor.item.pair_id : !!focus.shared)
            }
            close={() => edit(undefined)}
          />
        )}
    </AppScreen>
  );
}
