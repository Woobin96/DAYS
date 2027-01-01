import { useDaysToast } from "@/components/DaysToast";
import { PickerField } from "@/components/PickerField";
import { useState, useEffect, useRef } from "react";
import { View } from "react-native";
import { AppButton, AppText, AppChip, SectionHeader } from "@/components";
import { Field } from "../calendar/Inputs";
import { useSession } from "../auth/Session";
import { supabase } from "@/services/auth/client";
import { validDay } from "@/utils/dates";
import type { Kind, Rule } from "../../../supabase/functions/_shared/plan";
export const changed = new Set<() => void>();
export const clockOK = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export function useRule(
  kind: Kind,
  source: string,
  calendar_id = "",
  legacy?: number | null,
) {
  const {
    state: { account },
  } = useSession();
  const touched = useRef(false);
  const toast = useDaysToast();
  const [inherited, inherit] = useState(false);
  const [value, set] = useState<Rule>(),
    [dirty, mark] = useState(false),
    [minutes, input] = useState("");
  useEffect(() => {
    let live = true;
    const init = {
      kind,
      source,
      calendar_id,
      offsets: legacy == null ? [] : [legacy],
      clock: "09:00",
      custom_day: null,
      annual: false,
    };
    touched.current = false;
    inherit(legacy == null);
    set(init);
    mark(false);
    if (account)
      void (async () => {
        const [{ data: rule }, { data: prefs }] = await Promise.all([
          source
            ? supabase()
                .from("notification_rules")
                .select("*")
                .match({ kind, source, calendar_id, user_id: account.id })
                .maybeSingle()
            : Promise.resolve({ data: null }),
          supabase()
            .from("notification_preferences")
            .select("default_clock")
            .eq("user_id", account.id)
            .maybeSingle(),
        ]);
        if (live && !touched.current) {
          inherit(!rule && legacy == null);
          set({
            ...init,
            ...rule,
            clock: (rule?.clock ?? prefs?.default_clock ?? init.clock).slice(
              0,
              5,
            ),
          });
        }
      })().catch(() => {});
    return () => {
      live = false;
    };
  }, [kind, source, calendar_id, account?.id]);
  const error =
    value &&
    (!clockOK(value.clock) ||
      (value.custom_day && !validDay(value.custom_day)) ||
      value.offsets.length > 16)
      ? "알림 날짜와 시간, 개수(최대 16개)를 확인해 주세요."
      : "";
  async function save(id?: string) {
    if (!dirty) return true;
    if (!value || !account || error) return false;
    try {
      const { error: e } = await supabase()
        .from("notification_rules")
        .upsert({ ...value, user_id: account.id, source: id ?? source });
      if (e) throw e;
      mark(false);
      changed.forEach((f) => f());
      if (!id) toast.success("알림 설정이 저장되었습니다.");
      return true;
    } catch {
      toast.error(
        id
          ? "내용은 저장됐지만 알림 설정을 저장하지 못했습니다."
          : "알림 설정을 저장하지 못했습니다.",
      );
      return false;
    }
  }
  if (!account || !value) return { save, error, ui: null };
  function patch(v: Partial<Rule>) {
    touched.current = true;
    inherit(false);
    mark(true);
    set((old) => old && { ...old, ...v });
  }
  const offsets = value.offsets;
  const day = kind === "dday";
  const factor = day ? 1440 : 1;
  const options = day
    ? [30, 14, 7, 3, 1, 0]
    : [0, 5, 10, 15, 30, 60, 120, 1440];
  function toggle(n: number) {
    patch({
      offsets: offsets.includes(n)
        ? offsets.filter((x) => x !== n)
        : [...offsets, n],
    });
  }
  return {
    save,
    error,
    ui: (
      <View style={{ gap: 10 }}>
        <SectionHeader>알림</SectionHeader>
        <AppText variant="caption">
          {kind === "google"
            ? "이 발생일에만 적용합니다. Google 알림이 별도로 울릴 수 있어요."
            : day
              ? "여러 날짜 선택 가능"
              : kind === "task"
                ? "중요도와 마감 시간을 기준으로 알립니다. 반복 시 전체에 적용됩니다."
                : "여러 시점 선택 가능 · 반복 일정 전체에 적용됩니다."}{" "}
          {inherited
            ? "MY 기본 알림을 따릅니다."
            : "개별 알림 설정을 사용합니다."}
        </AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          <AppChip
            label="알림 없음"
            selected={!inherited && !offsets.length && !value.custom_day}
            onPress={() => patch({ offsets: [], custom_day: null })}
          />
          {[...new Set([...options.map((n) => n * factor), ...offsets])].map(
            (n) => (
              <AppChip
                key={n}
                label={
                  day
                    ? n
                      ? "D-" + n / 1440
                      : "D-Day"
                    : n === 0
                      ? kind === "task"
                        ? "마감 시각"
                        : "시작 시각"
                      : n === 1440
                        ? "하루 전"
                        : n % 60
                          ? n + "분 전"
                          : n / 60 + "시간 전"
                }
                selected={offsets.includes(n)}
                onPress={() => toggle(n)}
              />
            ),
          )}
        </View>
        <Field
          label={day ? "직접 지정 (일 전)" : "직접 지정 (분 전)"}
          value={minutes}
          update={input}
        />
        <AppButton
          label="시점 추가"
          onPress={
            /^\d{1,6}$/.test(minutes) &&
            Number(minutes) * factor <= 525600 &&
            !offsets.includes(Number(minutes) * factor)
              ? () => {
                  toggle(Number(minutes) * factor);
                  input("");
                }
              : undefined
          }
        />
        {(day || kind === "task") && (
          <PickerField
            clearable
            label="별도 알림 날짜 (선택)"
            value={value.custom_day || ""}
            update={(s) => patch({ custom_day: s || null })}
          />
        )}
        <PickerField
          time
          label={
            day
              ? "알림 시간"
              : kind === "task"
                ? "별도 날짜 또는 마감 시간 미지정 시"
                : "종일 일정 알림 기준 시간"
          }
          value={value.clock}
          update={(clock) => patch({ clock })}
        />
        {day && (
          <AppChip
            label="매년 기념일 알림"
            selected={value.annual}
            onPress={() => patch({ annual: !value.annual })}
          />
        )}
        {!!error && <AppText>{error}</AppText>}
        {kind === "google" && source && (
          <AppButton
            label="DAYS 알림 저장"
            onPress={dirty && !error ? () => void save() : undefined}
          />
        )}
      </View>
    ),
  };
}
