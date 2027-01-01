import { useDaysToast } from "@/components/DaysToast";
import { Segments } from "@/components";
import { Columns } from "@/components/Layout";
import { Reveal } from "@/components/Motion";
import { RoutineCard } from "../routine/Card";
import { Pressable, View } from "react-native";
import {
  AppScreen,
  Row,
  AppText,
  SectionHeader,
  AppIconButton,
} from "@/components";
import { useTogether } from "./Store";
import { useCalendar } from "../calendar/Store";
import { useTheme } from "@/theme";
import { dates, togetherEvents } from "@/services/together/model";
import { daysTogether } from "@/services/together/dates";
import { fields } from "@/services/calendar/dates";
import { shiftDay } from "@/utils/dates";
import { People, useAction } from "./Manage";
import { Entries } from "./Entries";
import { Item } from "../account/Parts";
import { useMemo } from "react";
export function Modes() {
  const { pair, our, switchMode } = useTogether();
  if (!pair) return null;
  return (
    <Segments
      labels={["MY DAYS", "OUR DAYS"]}
      index={Number(our)}
      select={(i) => switchMode(i === 1)}
    />
  );
}
export function OurDays() {
  const toast = useDaysToast();
  const { pair, today, run, refresh, now } = useTogether(),
    { zone, open } = useCalendar(),
    { colors } = useTheme();
  const { act, status } = useAction();
  const upcoming = useMemo(
    () =>
      pair
        ? togetherEvents(pair, today, shiftDay(today, 90), zone)
            .filter((e) => e.allDay || Date.parse(e.endsAt) > now)
            .slice(0, 8)
        : [],
    [pair, today, zone, now],
  );
  if (!pair) return null;
  const count = daysTogether(pair.since, today);
  return (
    <AppScreen wide onRefresh={() => void refresh()}>
      <Modes />
      <Reveal
        style={{
          gap: 16,
          backgroundColor: colors.paper,
          padding: 20,
          borderRadius: 16,
        }}
      >
        <People people={pair.people} />
        <View style={{ alignItems: "center", gap: 4 }}>
          <AppText variant="h2">{pair.nickname}</AppText>
          <AppText variant="display" style={{ color: colors.primary }}>
            D+{count.toLocaleString()}
          </AppText>
          <AppText style={{ color: colors.muted }}>
            {pair.since}부터 · 한국 시간 기준
          </AppText>
        </View>
      </Reveal>
      <Columns
        main={
          <>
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
                  <SectionHeader>다가오는 우리 일정</SectionHeader>
                </View>
                <AppIconButton
                  label="커플 일정 추가"
                  icon="plus"
                  onPress={() => open({ date: today, couple: pair.id })}
                />
              </Row>
              {!upcoming.length && (
                <AppText style={{ color: colors.muted }}>
                  90일 안에 예정된 일정이 없어요.
                </AppText>
              )}
              {upcoming.map((e) => {
                const { start, from } = fields(e, zone);
                return (
                  <Pressable
                    key={e.id}
                    accessibilityRole="button"
                    style={{ minHeight: 52, gap: 4 }}
                    onPress={() => open({ event: e, date: start })}
                  >
                    <AppText
                      variant="caption"
                      style={{ color: colors.primary }}
                    >
                      {start} · {e.allDay ? "종일" : from}
                    </AppText>
                    <AppText variant="large">{e.title}</AppText>
                  </Pressable>
                );
              })}
            </View>
            <RoutineCard shared />
            <View
              style={{
                gap: 12,
                borderTopWidth: 1,
                borderColor: colors.border,
                paddingTop: 12,
              }}
            >
              <SectionHeader>우리 기념일</SectionHeader>
              <Item
                label="Calendar에 표시"
                selected={pair.show_dates}
                toggle={(show_dates) =>
                  void act(async () => {
                    await run("profile", {
                      nickname: pair.nickname,
                      since: pair.since,
                      revision: pair.revision,
                      show_dates,
                    });
                    toast.success("설정이 변경되었습니다.");
                  })
                }
              />
              {status}
              {dates(
                pair,
                pair.since,
                [shiftDay(today, 367), shiftDay(pair.since, 1000)]
                  .sort()
                  .at(-1)!,
              )
                .filter(
                  (a) =>
                    (a.day >= today && a.day < shiftDay(today, 367)) ||
                    /^d\d+$/.test(a.id),
                )
                .map((a) => (
                  <Row key={a.id}>
                    <AppText style={{ flex: 1 }}>{a.title}</AppText>
                    <AppText
                      style={{
                        color: a.day >= today ? colors.primary : colors.muted,
                      }}
                    >
                      {a.day}
                    </AppText>
                  </Row>
                ))}
            </View>
          </>
        }
        aside={
          <>
            {(["anniversary", "todo", "bucket", "diary"] as const).map(
              (kind) => (
                <Entries key={kind} kind={kind} pair={pair} />
              ),
            )}
          </>
        }
      />
    </AppScreen>
  );
}
