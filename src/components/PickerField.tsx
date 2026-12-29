import Feather from "@expo/vector-icons/Feather";
import { useState } from "react";
import {
  Keyboard,
  Modal,
  Pressable,
  View,
  ScrollView,
  Platform,
} from "react-native";
import { Picker } from "@react-native-picker/picker";
import { Temporal } from "@js-temporal/polyfill";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppText, AppButton, AppIconButton, Row } from "@/components";
import { useTheme } from "@/theme";
import { weekdayColor } from "@/services/calendar/dates";
import { localClock, weekdays } from "@/utils/dates";
import {
  initialSelection,
  pickerLabel,
  selectMonth,
  type PickerMode,
} from "@/utils/picker";
import brand from "@/constants/brand.json";

function Wheel({
  label,
  value,
  min = 0,
  count,
  select,
}: {
  label: string;
  value: number;
  min?: number;
  count: number;
  select: (n: number) => void;
}) {
  const { colors } = useTheme();
  return (
    <Picker
      accessibilityLabel={label}
      selectedValue={String(value)}
      onValueChange={(n) => select(Number(n))}
      dropdownIconColor={colors.text}
      style={{
        flex: 1,
        color: colors.text,
        backgroundColor: colors.secondary,
        ...(Platform.OS === "web" && {
          borderRadius: 12,
          borderWidth: 0,
          paddingHorizontal: 12,
          fontSize: 16,
        }),
        minHeight: Platform.OS === "ios" ? 216 : 52,
      }}
      itemStyle={{ color: colors.text, fontSize: 18 }}
    >
      {Array.from({ length: count }, (_, i) => i + min).map((n) => (
        <Picker.Item
          key={n}
          label={String(n).padStart(2, "0") + label}
          value={String(n)}
        />
      ))}
    </Picker>
  );
}
function CalendarGrid({
  day,
  select,
  today,
  monthOnly,
}: {
  day: string;
  select: (s: string) => void;
  today: string;
  monthOnly: boolean;
}) {
  const { colors } = useTheme();
  const d = Temporal.PlainDate.from(day);
  const month = day.slice(0, 7);
  const start = Math.max(1, Math.min(d.year - 100, 9799));
  const first = d.with({ day: 1 });
  const offset = first.dayOfWeek % 7;
  const days = Array.from(
    { length: Math.ceil((offset + d.daysInMonth) / 7) * 7 },
    (_, i) => first.add({ days: i - offset }).toString(),
  );
  return (
    <>
      <Row>
        <AppIconButton
          icon="chevron-left"
          label="이전 달"
          onPress={
            month === "0001-01"
              ? undefined
              : () => select(d.subtract({ months: 1 }).toString())
          }
        />
        <AppText variant="h3" style={{ flex: 1, textAlign: "center" }}>
          {d.year}년 {d.month}월
        </AppText>
        <AppIconButton
          icon="chevron-right"
          label="다음 달"
          onPress={
            month === "9999-12"
              ? undefined
              : () => select(d.add({ months: 1 }).toString())
          }
        />
      </Row>
      <Row>
        <Wheel
          label="년"
          min={start}
          count={201}
          value={d.year}
          select={(year) => select(selectMonth(day, year, d.month))}
        />
        <Wheel
          label="월"
          min={1}
          count={12}
          value={d.month}
          select={(m) => select(selectMonth(day, d.year, m))}
        />
      </Row>
      {!monthOnly && (
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {weekdays.map((w, i) => (
            <AppText
              key={w}
              style={{
                width: "14.2857%",
                textAlign: "center",
                color: colors[weekdayColor(days[i])],
              }}
            >
              {w}
            </AppText>
          ))}
          {days.map((s) => (
            <Pressable
              key={s}
              accessibilityRole="button"
              accessibilityLabel={s}
              disabled={s.length !== 10 || s < "0001-01-01"}
              accessibilityState={{ selected: s === day }}
              onPress={() => select(s)}
              style={{
                width: "14.2857%",
                minHeight: 48,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <View
                style={{
                  minWidth: 32,
                  minHeight: 32,
                  padding: 3,
                  justifyContent: "center",
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: s === today ? colors.primary : "transparent",
                  backgroundColor: s === day ? colors.primary : "transparent",
                }}
              >
                <AppText
                  style={{
                    textAlign: "center",
                    color:
                      s === day
                        ? colors.onPrimary
                        : s.startsWith(month)
                          ? colors[weekdayColor(s)]
                          : colors.muted,
                  }}
                >
                  {s.length === 10 && s >= "0001-01-01"
                    ? Number(s.slice(-2))
                    : ""}
                </AppText>
              </View>
            </Pressable>
          ))}
        </View>
      )}
      <AppButton
        label={monthOnly ? "이번 달" : "오늘"}
        onPress={() => select(monthOnly ? today.slice(0, 7) + "-01" : today)}
      />
    </>
  );
}
type Props = {
  label: string;
  value: string;
  update: (value: string) => void;
  zone?: string;
};

export function PickerDialog({
  label,
  value,
  update,
  zone = brand.zone,
  mode,
  cancel,
}: Props & {
  mode: PickerMode;
  cancel: () => void;
}) {
  const { colors } = useTheme();
  const today = localClock(new Date(), zone).date;
  const [pending, set] = useState(() => initialSelection(mode, value, today));
  const time = mode === "time";
  const [h, min] = time ? pending.split(":").map(Number) : [0, 0];
  return (
    // Web routes Escape to the parent until a modal animation finishes.
    <Modal
      transparent
      visible
      animationType={Platform.OS === "web" ? "none" : "fade"}
      onRequestClose={cancel}
    >
      <SafeAreaView
        style={{
          flex: 1,
          justifyContent: "center",
          backgroundColor: colors.background + "bb",
        }}
      >
        <ScrollView
          style={{
            maxHeight: "96%",
            width: "100%",
            maxWidth: 470,
            alignSelf: "center",
            flexGrow: 0,
            backgroundColor: colors.surface,
            borderRadius: 20,
          }}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          keyboardShouldPersistTaps="handled"
        >
          <AppText variant="h2" accessibilityRole="header">
            {label}
          </AppText>
          {time ? (
            <Row>
              <Wheel
                label="시"
                value={h}
                count={24}
                select={(n) =>
                  set(String(n).padStart(2, "0") + pending.slice(2))
                }
              />
              <Wheel
                label="분"
                value={min}
                count={60}
                select={(n) =>
                  set(pending.slice(0, 3) + String(n).padStart(2, "0"))
                }
              />
            </Row>
          ) : (
            <CalendarGrid
              day={pending}
              select={set}
              today={today}
              monthOnly={mode === "month"}
            />
          )}
          <Row>
            <View style={{ flex: 1 }}>
              <AppButton label="취소" onPress={cancel} />
            </View>
            <View style={{ flex: 1 }}>
              <AppButton
                label="확인"
                onPress={() => {
                  update(pending);
                  cancel();
                }}
              />
            </View>
          </Row>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

export function PickerField({
  time = false,
  clearable = false,
  ...props
}: Props & {
  inline?: boolean;
  time?: boolean;
  clearable?: boolean;
}) {
  const { colors } = useTheme();
  const [open, show] = useState(false);
  const { label, value, update } = props;
  const display = pickerLabel(value, time);
  return (
    <View
      style={{
        minWidth: 0,
        flexBasis: props.inline ? (time ? 96 : 180) : undefined,
        flexGrow: 1,
        flexShrink: 1,
        gap: 4,
      }}
    >
      <AppText>{label}</AppText>
      <Row
        style={{ gap: 0, backgroundColor: colors.secondary, borderRadius: 12 }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityValue={{ text: display }}
          accessibilityState={{ expanded: open }}
          onPress={() => {
            Keyboard.dismiss();
            show(true);
          }}
          style={{
            flex: 1,
            minHeight: 48,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            padding: 10,
          }}
        >
          <Feather
            name={time ? "clock" : "calendar"}
            size={16}
            color={colors.primary}
          />
          <AppText
            variant="large"
            style={{ flexShrink: 1, color: value ? colors.text : colors.muted }}
          >
            {display}
          </AppText>
        </Pressable>
        {clearable && !!value && (
          <AppIconButton
            icon="x"
            label={label + " 지우기"}
            onPress={() => update("")}
          />
        )}
      </Row>
      {open && (
        <PickerDialog
          {...props}
          mode={time ? "time" : "date"}
          cancel={() => show(false)}
        />
      )}
    </View>
  );
}
