import {AppModal} from "@/components/Motion";
import { useState } from "react";
import { Modal } from "react-native";
import {
  AppButton,
  AppScreen,
  AppHeader,
  AppIconButton,
  AppSwitch,
  AppText,
  AppChip,
  Row,
  AppCard,
  SectionHeader,
} from "@/components";
import { PickerField } from "@/components/PickerField";
import { useTheme } from "@/theme";
import {
  categories,
  icons,
  schedules,
  type Indexed,
} from "@/services/routine/model";
import { weekdays } from "@/utils/dates";
import { Field, Choices, Colors } from "../calendar/Inputs";
import { useRoutine } from "./Store";

const options = (values: string[]) =>
  Object.fromEntries(values.map((v) => [v, v]));
export function Editor({
  item,
  shared,
  close,
}: {
  item?: Indexed;
  shared: boolean;
  close: () => void;
}) {
  const { today, save, busy, error, pairId, list } = useRoutine();
  const rule = item?.periods[0],
    { colors } = useTheme();
  const [title, name] = useState(item?.title ?? ""),
    [note, memo] = useState(item?.note ?? "");
  const [icon, symbol] = useState(item?.icon ?? icons[0]),
    [category, group] = useState(item?.category ?? categories[0]),
    [color, tint] = useState(item?.color ?? "primary");
  const [start_day, start] = useState(rule?.start_day ?? today),
    [end_day, end] = useState(rule?.end_day ?? ""),
    [slot, time] = useState(rule?.slot ?? "");
  const range = {
    start: start_day,
    end: end_day,
    optional: true,
    commit(first: string, last: string) { start(first); end(last); },
  };
  const [days, repeat] = useState(rule?.days ?? schedules.매일),
    [remind, alarm] = useState(!!item?.remind);
  const [count, mode] = useState((rule?.goal ?? 1) > 1),
    [goal, target] = useState(String(Math.max(2, rule?.goal ?? 2)));
  const [couple, share] = useState(shared);
  const preset =
    Object.entries(schedules).find(([, v]) => v.join() === days.join())?.[0] ??
    "지정";
  const stale =
    item && list.some((r) => r.id === item.id && r.revision !== item.revision);
  const invalid = stale
    ? "다른 변경이 있어요. 창을 닫고 다시 열어 주세요."
    : !title.trim()
      ? "이름을 입력해 주세요."
      : end_day && end_day < start_day
        ? "종료일은 시작일보다 빠를 수 없어요."
        : !days.length
          ? "반복할 요일을 선택해 주세요."
          : count && (!/^[1-9]\d{0,2}$/.test(goal) || Number(goal) < 2)
            ? "목표는 2~999회로 입력해 주세요."
            : "";
  async function submit() {
    if (
      await save(item ? "edit" : "create", item, {
        title: title.trim(),
        icon,
        category,
        color,
        start_day,
        end_day: end_day || null,
        slot: slot || null,
        days,
        goal: count ? Number(goal) : 1,
        remind,
        note,
        pair_id: couple ? pairId : null,
      })
    )
      close();
  }
  return (
    <AppModal visible onRequestClose={close} animationType="none">
      <AppScreen full>
        <AppHeader
          title={item ? "루틴 수정" : "새 루틴"}
          right={<AppIconButton label="닫기" icon="x" onPress={close} />}
        />
        {pairId && !item && (
          <Choices
            items={{ me: "개인", our: "공동" }}
            value={couple ? "our" : "me"}
            select={(v) => share(v === "our")}
          />
        )}
        {couple && (
          <AppText>
            메모까지 두 사람에게 공개돼요. 각자 목표를 채우면 함께 달성해요.
          </AppText>
        )}
        <AppCard>
          <Field
            label="루틴 이름"
            value={title}
            update={name}
            maxLength={80}
            placeholder="예) 아침 물 한 잔"
          />
          <AppText>아이콘</AppText>
          <Choices items={options(icons)} value={icon} select={symbol} />
          <AppText>카테고리</AppText>
          <Choices
            items={options(categories)}
            value={category}
            select={group}
          />
          <AppText>색상</AppText>
          <Colors value={color} select={tint} />
        </AppCard>
        <AppCard>
          <SectionHeader>반복 일정</SectionHeader>
          <PickerField
            label="시작일"
            range={{ ...range, side: "start" }}
            value={start_day}
            update={start}
            zone="Asia/Seoul"
          />
          <PickerField
            label="종료일"
            range={{ ...range, side: "end" }}
            value={end_day}
            update={end}
            clearable
            zone="Asia/Seoul"
          />
          <Choices
            items={options(Object.keys(schedules))}
            value={preset}
            select={(v) => repeat(schedules[v as keyof typeof schedules])}
          />
          <AppText>요일 직접 선택</AppText>
          <Row style={{ flexWrap: "wrap", gap: 4 }}>
            {weekdays.map((v, i) => (
              <AppChip
                key={v}
                label={v}
                selected={days.includes(i)}
                onPress={() =>
                  repeat(
                    days.includes(i)
                      ? days.filter((d) => d !== i)
                      : [...days, i].sort(),
                  )
                }
              />
            ))}
          </Row>
          <PickerField
            label="수행 시간"
            value={slot}
            update={time}
            time
            clearable
            zone="Asia/Seoul"
          />
          <Row>
            <AppText style={{ flex: 1 }}>내 루틴 알림</AppText>
            <AppSwitch
              accessibilityLabel="내 루틴 알림"
              value={remind}
              onValueChange={alarm}
            />
          </Row>
          <AppText variant="caption" style={{ color: colors.muted }}>
            한국 시간 기준 · 시간 미설정 시 기본 알림 시간 적용
            {remind
              ? "\nMY 알림 설정에서 서버 푸시, Task 알림과 반복 일정 알림을 켜 주세요."
              : ""}
          </AppText>
        </AppCard>
        <AppCard>
          <SectionHeader>하루 목표</SectionHeader>
          <Choices
            items={{ check: "완료 여부", count: "횟수 기반" }}
            value={count ? "count" : "check"}
            select={(v) => mode(v === "count")}
          />
          {count && (
            <Field
              label="목표 횟수"
              value={goal}
              update={target}
              maxLength={3}
            />
          )}
          <Field
            label="메모"
            value={note}
            update={memo}
            multiline
            maxLength={2000}
          />
          {item && (
            <AppText>
              지난 기록은 유지돼요. 오늘 기록이 있으면 일정과 목표 변경은
              내일부터 적용돼요.
            </AppText>
          )}
        </AppCard>
        {!!(error || invalid) && (
          <AppText
            accessibilityLiveRegion="polite"
            style={{ color: colors.error }}
          >
            {error || invalid}
          </AppText>
        )}
        <AppButton
          label={busy ? "저장 중" : "루틴 저장"}
          onPress={busy || invalid ? undefined : submit}
        />
      </AppScreen>
    </AppModal>
  );
}
