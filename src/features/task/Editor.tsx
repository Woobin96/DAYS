import { PickerField } from "@/components/PickerField";
import { View, Pressable } from "react-native";
import { randomUUID } from "expo-crypto";
import { useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import {
  AppText,
  Row,
  AppIconButton,
  AppTextInput,
  AppButton,
  AppChip,
  AppSwitch,
  SectionHeader,
} from "@/components";
import { useTheme } from "@/theme";
import {
  priorities,
  repetition,
  type Fields,
  type Rule,
  type Checklist,
} from "@/services/task/model";
import { Choices, Field } from "../calendar/Inputs";
import { shiftDay, weekdays } from "@/utils/dates";
import { ListChoices } from "./Lists";
import { useTasks } from "./Store";

export function ChecklistRows({
  items,
  change,
  edit = false,
  disabled = false,
}: {
  items: Checklist;
  change: (next: Checklist) => void;
  edit?: boolean;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  function move(i: number, to: number) {
    const copy = [...items];
    copy.splice(to, 0, copy.splice(i, 1)[0]);
    change(copy);
  }
  return (
    <View style={{ gap: 8 }}>
      <SectionHeader>
        하위 할 일 {items.filter((s) => s.done).length}/{items.length}
      </SectionHeader>
      {items.map((item, i) => (
        <View key={item.id}>
          <Row style={{ gap: 4 }}>
            <AppIconButton
              label={
                (item.title || "항목 " + (i + 1)) +
                (item.done ? " 완료 취소" : " 완료")
              }
              icon={item.done ? "check-square" : "square"}
              onPress={
                disabled
                  ? undefined
                  : () =>
                      change(
                        items.map((s) =>
                          s.id === item.id ? { ...s, done: !s.done } : s,
                        ),
                      )
              }
            />
            {edit ? (
              <AppTextInput
                accessibilityLabel={"하위 할 일 " + (i + 1)}
                value={item.title}
                maxLength={160}
                style={{ flex: 1 }}
                onChangeText={(title) =>
                  change(
                    items.map((s) => (s.id === item.id ? { ...s, title } : s)),
                  )
                }
                placeholder="내용 입력"
              />
            ) : (
              <AppText
                style={{
                  flex: 1,
                  color: item.done ? colors.muted : colors.text,
                  textDecorationLine: item.done ? "line-through" : "none",
                }}
              >
                {item.title}
              </AppText>
            )}
          </Row>
          {edit && (
            <Row style={{ gap: 4, justifyContent: "flex-end" }}>
              <AppIconButton
                label={"항목 " + (i + 1) + " 위로"}
                icon="arrow-up"
                onPress={i > 0 ? () => move(i, i - 1) : undefined}
              />
              <AppIconButton
                label={"항목 " + (i + 1) + " 아래로"}
                icon="arrow-down"
                onPress={
                  i < items.length - 1 ? () => move(i, i + 1) : undefined
                }
              />
              <AppIconButton
                label={"항목 " + (i + 1) + " 삭제"}
                icon="trash-2"
                onPress={() => change(items.filter((s) => s.id !== item.id))}
              />
            </Row>
          )}
        </View>
      ))}
      {edit && (
        <AppButton
          label="+ 하위 할 일"
          onPress={
            items.length < 100
              ? () =>
                  change([
                    ...items,
                    { id: randomUUID(), done: false, title: "" },
                  ])
              : undefined
          }
        />
      )}
    </View>
  );
}
function Repeat({
  due,
  zone,
  value,
  change,
}: {
  due: string;
  zone: string;
  value: Rule | null;
  change: (rule: Rule | null) => void;
}) {
  const { today } = useTasks();
  const kind = value?.kind ?? "none";
  const units = {
    daily: "일",
    monthly: "개월",
    yearly: "년",
    weekday: "주",
    weekend: "주",
    custom: "주",
    weekly: "주",
  };
  return (
    <View style={{ gap: 12 }}>
      <SectionHeader>반복</SectionHeader>
      <Choices
        items={repetition}
        value={kind}
        select={(s) =>
          change(
            s === "none"
              ? null
              : {
                  kind: s as Rule["kind"],
                  interval: 1,
                  days: [],
                  until: null,
                  count: null,
                },
          )
        }
      />
      {value && (
        <>
          {kind === "custom" && (
            <Row style={{ gap: 5, flexWrap: "wrap" }}>
              {weekdays.map((name, n) => (
                <AppChip
                  label={name}
                  key={n}
                  selected={value.days.includes(n)}
                  onPress={() =>
                    change({
                      ...value,
                      days: value.days.includes(n)
                        ? value.days.filter((i) => i !== n)
                        : [...value.days, n],
                    })
                  }
                />
              ))}
            </Row>
          )}
          <Field
            label={"반복 간격 (" + units[value.kind] + ")"}
            value={String(value.interval || "")}
            update={(s) => {
              if (/^\d{0,3}$/.test(s))
                change({ ...value, interval: Number(s) });
            }}
          />
          <Choices
            items={{
              forever: "종료 없음",
              until: "날짜까지",
              count: "횟수 지정",
            }}
            value={
              value.until !== null
                ? "until"
                : value.count !== null
                  ? "count"
                  : "forever"
            }
            select={(s) =>
              change({
                ...value,
                until:
                  s === "until"
                    ? (value.until ?? shiftDay(due > today ? due : today, 30))
                    : null,
                count: s === "count" ? 5 : null,
              })
            }
          />
          {value.until !== null && (
            <PickerField
              zone={zone}
              clearable
              min={due}
              label="반복 종료일"
              value={value.until}
              update={(until) => change({ ...value, until: until || null })}
            />
          )}
          {value.count !== null && (
            <Field
              label="반복 횟수"
              value={String(value.count || "")}
              update={(s) => {
                if (/^\d{0,6}$/.test(s)) change({ ...value, count: Number(s) });
              }}
            />
          )}
        </>
      )}
    </View>
  );
}
export function Editor({
  d,
  patch,
  quick,
  one,
}: {
  d: Fields;
  patch: (p: Partial<Fields>) => void;
  quick: boolean;
  one: boolean;
}) {
  const { colors } = useTheme();
  const { today } = useTasks();
  const [more, expand] = useState(!quick);
  const optionalDue = !one && !d.recurrence_rule;
  function changeDue(day: string) {
    if (day) patch({ due_date: day });
    else if (optionalDue)
      patch({ due_date: null, due_time: null, reminder_minutes: null });
  }
  return (
    <>
      <Field
        label="제목"
        value={d.title}
        update={(title) => patch({ title })}
        maxLength={160}
        placeholder="무엇을 해야 하나요?"
      />
      <View style={{ gap: 8 }}>
        <PickerField
          min={d.start_date ?? undefined}
          label="마감일"
          zone={d.timezone}
          clearable={optionalDue}
          value={d.due_date ?? ""}
          update={changeDue}
        />
        <Choices
          items={{
            ...(optionalDue ? { none: "날짜 없음" } : {}),
            [today]: "오늘",
            [shiftDay(today, 1)]: "내일",
          }}
          value={d.due_date ?? "none"}
          select={(v) => changeDue(v === "none" ? "" : v)}
        />
      </View>
      <View style={{ gap: 8 }}>
        <AppText>우선순위</AppText>
        <Choices
          items={priorities}
          value={d.priority}
          select={(s) => patch({ priority: s as Fields["priority"] })}
        />
      </View>
      <View style={{ gap: 8 }}>
        <AppText>목록</AppText>
        <ListChoices
          value={d.list_id}
          change={(list_id) => patch({ list_id })}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: more }}
        onPress={() => expand(!more)}
      >
        <Row style={{ minHeight: 48 }}>
          <AppText variant="h3" style={{ flex: 1 }}>
            상세 설정
          </AppText>
          <Feather
            name={more ? "chevron-up" : "chevron-down"}
            color={colors.primary}
            size={22}
          />
        </Row>
      </Pressable>
      {more && (
        <>
          <PickerField
            zone={d.timezone}
            clearable
            max={d.due_date ?? undefined}
            label="시작일"
            value={d.start_date ?? ""}
            update={(s) => patch({ start_date: s || null })}
          />
          <PickerField
            time
            clearable
            label="마감 시간"
            value={d.due_time ?? ""}
            update={(s) => patch({ due_time: s || null })}
          />
          {!one && (
            <Repeat
              due={d.due_date ?? today}
              zone={d.timezone}
              value={d.recurrence_rule}
              change={(recurrence_rule) =>
                patch({
                  recurrence_rule,
                  ...(recurrence_rule
                    ? { due_date: d.due_date ?? today, completed_at: null }
                    : {}),
                })
              }
            />
          )}
          <Field
            label="메모"
            value={d.description}
            update={(description) => patch({ description })}
            maxLength={3000}
            multiline
          />
          <ChecklistRows
            items={d.subitems}
            change={(subitems) => patch({ subitems })}
            edit
          />
          <Row>
            <AppText style={{ flex: 1 }}>Calendar 표시</AppText>
            <AppSwitch
              accessibilityLabel="Calendar 표시"
              value={d.show_in_calendar}
              onValueChange={(show_in_calendar) => patch({ show_in_calendar })}
            />
          </Row>
          <Field
            label="사용자 지정 순서"
            value={String(d.sort_order)}
            update={(s) => {
              if (/^\d{0,6}$/.test(s)) patch({ sort_order: Number(s) });
            }}
          />
        </>
      )}
    </>
  );
}
