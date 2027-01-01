import { useState } from "react";
import { View, Pressable } from "react-native";
import { AppText, AppChip, AppButton, Row, BottomSheet } from "@/components";
import { useTheme } from "@/theme";
import { density, type Display } from "@/storage/calendarDisplay";
import { modes, type Mode } from "@/services/calendar/dates";
import {
  availableSources,
  encodeSources,
  type Source,
} from "@/services/calendar/filters";

export function Filters({
  display,
  sources,
  paired,
  close,
  apply,
}: {
  display: Display;
  sources: Source[];
  paired: boolean;
  close: () => void;
  apply: (value: string, display: Display) => void;
}) {
  const { colors } = useTheme();
  const all = availableSources(paired);
  const [selection, set] = useState(sources);
  const [draft, update] = useState(display);
  const change = (patch: Partial<Display>) => update({ ...draft, ...patch });
  const chosen = all.filter((s) => selection.includes(s));
  return (
    <BottomSheet visible onClose={close}>
      <Row>
        <View style={{ flex: 1 }}>
          <AppText variant="h3">일정 유형</AppText>
        </View>
        <AppButton label="필터 초기화" tone="quiet" onPress={() => set(all)} />
      </Row>
      <Row style={{ flexWrap: "wrap", gap: 6 }}>
        {(["전체", ...all] as const).map((s) => {
          const checked =
            s === "전체" ? chosen.length === all.length : chosen.includes(s);
          return (
            <Pressable
              key={s}
              accessibilityRole="checkbox"
              accessibilityState={{ checked }}
              onPress={() =>
                set(
                  s === "전체"
                    ? all
                    : checked
                      ? chosen.filter((v) => v !== s)
                      : [...chosen, s],
                )
              }
              style={{
                minHeight: 48,
                minWidth: 48,
                flexGrow: 1,
                justifyContent: "center",
              }}
            >
              <AppText
                variant="label"
                style={{
                  padding: 10,
                  textAlign: "center",
                  borderRadius: 10,
                  overflow: "hidden",
                  backgroundColor: checked ? colors.selected : colors.secondary,
                  color: checked ? colors.primary : colors.muted,
                }}
              >
                {s === "DAYS" ? "개인" : s === "Task" ? "To-Do" : s}
              </AppText>
            </Pressable>
          );
        })}
      </Row>
      {!chosen.length && (
        <AppText>일정 유형을 하나 이상 선택해 주세요.</AppText>
      )}
      <AppText variant="h3" style={{ marginVertical: 8 }}>
        표시 설정
      </AppText>

      <View style={{ gap: 8 }}>
        <AppText>시작 보기</AppText>
        <Row style={{ flexWrap: "wrap" }}>
          <AppChip
            label="마지막 보기"
            selected={draft.initial === "last"}
            onPress={() => change({ initial: "last" })}
          />
          {(Object.keys(modes) as Mode[]).map((m) => (
            <AppChip
              key={m}
              label={modes[m]}
              selected={draft.initial === m}
              onPress={() => change({ initial: m })}
            />
          ))}
        </Row>
        <Row style={{ flexWrap: "wrap" }}>
          {([0, 1] as const).map((start) => (
            <AppChip
              key={start}
              label={start ? "월요일 시작" : "일요일 시작"}
              selected={draft.start === start}
              onPress={() => change({ start })}
            />
          ))}
          <AppChip
            label="인접 월 표시"
            selected={draft.adjacent}
            onPress={() => change({ adjacent: !draft.adjacent })}
          />
          <AppChip
            label="글자 대비 높이기"
            selected={draft.contrast}
            onPress={() => change({ contrast: !draft.contrast })}
          />
        </Row>
        <AppText>월간 일정 간격</AppText>
        <Row style={{ flexWrap: "wrap" }}>
          {(Object.keys(density) as (keyof typeof density)[]).map((spacing) => (
            <AppChip
              key={spacing}
              label={density[spacing]}
              selected={draft.spacing === spacing}
              onPress={() => change({ spacing })}
            />
          ))}
        </Row>
      </View>
      <Row style={{ marginTop: 12 }}>
        <View style={{ flex: 1 }}>
          <AppButton label="취소" tone="quiet" onPress={close} />
        </View>
        <View style={{ flex: 1 }}>
          <AppButton
            label="적용"
            tone="accent"
            onPress={
              chosen.length
                ? () => apply(encodeSources(chosen, paired), draft)
                : undefined
            }
          />
        </View>
      </Row>
    </BottomSheet>
  );
}
