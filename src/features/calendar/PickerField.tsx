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
import { monthDays, weekdayColor } from "@/services/calendar/dates";
import { localClock, weekdays, weekdayOf, validDay } from "@/utils/dates";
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
        backgroundColor: colors.surface,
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
}: {
  day: string;
  select: (s: string) => void;
  today: string;
}) {
  const { colors } = useTheme();
  const d = Temporal.PlainDate.from(day);
  const month = day.slice(0, 7);
  const start = Math.max(2, Math.min(d.year - 100, 9798));
  const days = monthDays(day);
  return (
    <>
      <Row>
        <AppIconButton
          icon="chevron-left"
          label="이전 달"
          onPress={() => select(d.subtract({ months: 1 }).toString())}
        />
        <AppText variant="h3" style={{ flex: 1, textAlign: "center" }}>
          {d.year}년 {d.month}월
        </AppText>
        <AppIconButton
          icon="chevron-right"
          label="다음 달"
          onPress={() => select(d.add({ months: 1 }).toString())}
        />
      </Row>
      <Row>
        <Wheel
          label="년"
          min={start}
          count={201}
          value={d.year}
          select={(year) => select(d.with({ year }).toString())}
        />
        <Wheel
          label="월"
          min={1}
          count={12}
          value={d.month}
          select={(m) => select(d.with({ month: m }).toString())}
        />
      </Row>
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
                {Number(s.slice(-2))}
              </AppText>
            </View>
          </Pressable>
        ))}
      </View>
      <AppButton label="오늘" onPress={() => select(today)} />
    </>
  );
}
export function PickerField({
  label,
  value,
  update,
  time = false,
  zone = brand.zone,
}: {
  label: string;
  value: string;
  update: (v: string) => void;
  time?: boolean;
  zone?: string;
}) {
  const { colors } = useTheme();
  const [pending, set] = useState<string>();
  const today = localClock(new Date(), zone).date;
  const [y, m, d] = value.split("-").map(Number);
  const [h, min] = (pending ?? "00:00").split(":").map(Number);
  const cancel = () => set(undefined);
  return (
    <View style={{ flexGrow: 1, flexShrink: 1, gap: 4 }}>
      <AppText>{label}</AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: value }}
        onPress={() => {
          Keyboard.dismiss();
          set(time ? value : validDay(value) ? value : today);
        }}
        style={{
          minHeight: 48,
          justifyContent: "center",
          padding: 10,
          borderRadius: 12,
          backgroundColor: colors.secondary,
        }}
      >
        <AppText variant="large">
          {time
            ? value
            : value
              ? y +
                "년 " +
                m +
                "월 " +
                d +
                "일 (" +
                weekdays[weekdayOf(value)] +
                ")"
              : "날짜 선택"}
        </AppText>
      </Pressable>
      {pending !== undefined && (
        <Modal transparent visible animationType="fade" onRequestClose={cancel}>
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
              <AppText variant="h2">{label}</AppText>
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
                <CalendarGrid day={pending} select={set} today={today} />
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
      )}
    </View>
  );
}
