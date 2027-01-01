import {AppModal} from "@/components/Motion";
import Feather from "@expo/vector-icons/Feather";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Keyboard, Platform, Pressable, ScrollView, View, useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppText, AppButton, AppIconButton, Row } from "@/components";
import { useTheme } from "@/theme";
import { useSettings } from "@/features/account/Settings";
import { formatClock } from "@/services/account/settings";
import { localClock } from "@/utils/dates";
import {
  allowedDay, boundedDay, initialSelection, pickerLabel, rangeError, type PickerMode,
} from "@/utils/picker";
import brand from "@/constants/brand.json";
import { DaysDatePicker } from "./picker/DaysDatePicker";
import { DaysTimePicker } from "./picker/DaysTimePicker";

type Range = {
  start: string;
  end: string;
  side: "start" | "end";
  optional?: boolean;
  suggestEnd?: (start: string) => string;
  commit: (start: string, end: string, editedEnd: boolean) => void;
};

type Props = {
  label: string;
  value: string;
  update: (value: string) => void;
  zone?: string;
  min?: string;
  max?: string;
  range?: Range;
  validate?: (value: string) => string;
};

function DaysPickerModal({ label, summary, children, cancel, confirm, error, waiting }: {
  label: string;
  summary: string;
  children: ReactNode;
  cancel: () => void;
  confirm: () => void;
  error: string;
  waiting: boolean;
}) {
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const compact = width < 360 || height < 560;
  const pad = compact ? 8 : 16;
  return (
    <AppModal transparent visible animationType={Platform.OS === "web" ? "none" : "fade"}
      supportedOrientations={["portrait", "portrait-upside-down", "landscape-left", "landscape-right"]}
      onRequestClose={cancel}>
      <SafeAreaView style={{
        flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.scrim,
      }}>
        <Pressable accessible={false} onPress={cancel} style={{
          position: "absolute", left: 0, right: 0, top: 0, bottom: 0,
        }} />
        <View accessibilityViewIsModal style={{
          maxHeight: "96%", width: "96%", maxWidth: 440, backgroundColor: colors.elevated,
          borderRadius: 16, overflow: "hidden", flexShrink: 1,
        }}>
          <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled"
            style={{ flexGrow: 0, flexShrink: 1 }}
            contentContainerStyle={{ padding: pad, gap: 12 }}>
            <View style={{ gap: 4 }}>
              <AppText variant="body" accessibilityRole="header" style={{ color: colors.muted }}>
                {label}
              </AppText>
              <AppText variant={compact ? "h3" : "h2"} accessibilityLiveRegion="polite"
                style={{ color: colors.text }}>{summary}</AppText>
            </View>
            {children}
          </ScrollView>
          <View style={{ borderTopWidth: 1, borderColor: colors.border, padding: pad, gap: 8 }}>
            {!!error && <AppText accessibilityRole="alert" style={{ color: colors.error }}>{error}</AppText>}
            <Row>
              <Pressable accessibilityRole="button" onPress={cancel}
                style={{ flex: 1, alignItems: "center", justifyContent: "center", minHeight: 52 }}>
                <AppText variant="large">취소</AppText>
              </Pressable>
              <View style={{ flex: 2 }}>
                <AppButton tone="accent" label="선택" onPress={waiting || error ? undefined : confirm} />
              </View>
            </Row>
          </View>
        </View>
      </SafeAreaView>
    </AppModal>
  );
}

function DaysDateRangePicker({ start, end, editing, switchTo, optional, clear }: {
  start: string;
  end: string;
  editing: Range["side"];
  switchTo: (side: Range["side"]) => void;
  optional?: boolean;
  clear: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Row style={{ gap: 6 }}>
      {(["start", "end"] as const).map((side) => {
        const selected = editing === side;
        return (
          <Pressable key={side} accessibilityRole="button" accessibilityState={{ selected }}
            onPress={() => switchTo(side)}
            style={{
              flex: 1, padding: 8, gap: 2, minHeight: 52, borderRadius: 12, borderWidth: 1,
              borderColor: selected ? colors.primary : colors.border,
              backgroundColor: selected ? colors.primary + "12" : colors.surface,
            }}>
            <AppText variant="caption" style={{ color: selected ? colors.primary : colors.muted }}>
              {side === "start" ? "시작일" : "종료일"}
            </AppText>
            <AppText>{side === "start" ? start : end || "종료 없음"}</AppText>
          </Pressable>
        );
      })}
      {optional && !!end && <AppIconButton label="종료일 지우기" icon="x" onPress={clear} />}
    </Row>
  );
}

export function PickerDialog({
  label, value, update, zone = brand.zone, mode, cancel, range, min, max, validate,
}: Props & { mode: PickerMode; cancel: () => void }) {
  const { value: { hour12 }, pulse } = useSettings();
  const today = localClock(new Date(), zone).date;
  const [pending, set] = useState(() => {
    const initial = initialSelection(mode, value, today);
    return mode === "date" && !value ? boundedDay(initial, min, max) : initial;
  });
  const [start, setStart] = useState(range?.start ?? "");
  const [end, setEnd] = useState(range?.end ?? "");
  const [side, edit] = useState<Range["side"]>(range?.side ?? "start");
  const [editedEnd, markEnd] = useState(false);
  const finished = useRef(false);
  const spinning = useRef(new Set<string>());
  const [waiting, wait] = useState(false);
  const time = mode === "time";
  const lower = range && side === "end" ? start : min;
  const upper = range && side === "start" && (!range.suggestEnd || editedEnd) && end ? end : max;
  const chosen = range ? (side === "start" ? start : end) : pending;
  const cursor = allowedDay(chosen) ? chosen : boundedDay(today, lower, upper);
  const error = range ? rangeError(start, end, range.optional) :
    !time && !allowedDay(pending, min, max) ? "선택 가능한 날짜 범위를 확인해 주세요." :
    validate?.(pending) ?? "";
  const summary = time ? formatClock(pending, hour12) :
    mode === "month" ? pending.slice(0, 4) + "년 " + Number(pending.slice(5, 7)) + "월" :
    chosen ? pickerLabel(chosen, false) : "종료 없음";

  function choose(day: string) {
    pulse();
    if (!range) set(day);
    else if (side === "end") { setEnd(day); markEnd(true); }
    else {
      setStart(day);
      if (!editedEnd && range.suggestEnd) setEnd(range.suggestEnd(day));
    }
  }
  function finish(save: boolean) {
    if (finished.current || (save && (error || spinning.current.size))) return;
    finished.current = true;
    if (save) {
      if (range) range.commit(start, end, editedEnd);
      else update(pending);
      pulse();
    }
    cancel();
  }
  return (
    <DaysPickerModal
      label={range ? "기간 선택" : label} summary={summary} error={error} waiting={waiting}
      cancel={() => finish(false)} confirm={() => finish(true)}
    >
      {range && (
        <DaysDateRangePicker
          start={start} end={end} editing={side} optional={range.optional}
          switchTo={edit} clear={() => { setEnd(""); markEnd(true); edit("end"); }}
        />
      )}
      {time ? (
        <DaysTimePicker
          time={pending} hour12={hour12} change={(transform) => { set(transform); pulse(); }}
          moving={(column, busy) => {
            if (busy) spinning.current.add(column);
            else spinning.current.delete(column);
            wait(spinning.current.size > 0);
          }}
        />
      ) : (
        <DaysDatePicker key={side} day={cursor} today={today} select={choose}
          range={range && end ? [start, end] : undefined}
          monthOnly={mode === "month"} min={lower} max={upper} />
      )}
    </DaysPickerModal>
  );
}

// The owning field releases its lease even when the editor is dismissed externally.
let owner: symbol | undefined;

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
  const [clear, askClear] = useState(false);
  const { value: { hour12 } } = useSettings();
  const display = time && value ? formatClock(value, hour12) : pickerLabel(value, time);
  const id = useRef(Symbol("picker"));
  function launch(removing: boolean) {
    if (owner) return;
    owner = id.current;
    Keyboard.dismiss();
    askClear(removing);
    show(true);
  }
  function close() {
    if (owner === id.current) owner = undefined;
    show(false);
  }
  useEffect(() => {
    const key = id.current;
    return () => { if (owner === key) owner = undefined; };
  }, []);
  return (
    <View
      style={{
        minWidth: 0,
        flexBasis: props.inline ? (time ? (hour12 ? 142 : 112) : 180) : undefined,
        flexGrow: 1,
        flexShrink: 1,
        gap: 4,
      }}
    >
      <AppText>{label}</AppText>
      <Row
        style={{ gap: 0, backgroundColor: colors.surface, borderRadius: 10,borderColor:colors.border,borderWidth:1 }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityValue={{ text: display }}
          accessibilityState={{ expanded: open }}
          onPress={() => launch(false)}
          style={{
            flex: 1,
            minHeight: 48,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            padding: 12,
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
            onPress={() => launch(true)}
          />
        )}
      </Row>
      {open && (clear ? (
        <DaysPickerModal
          label={label} summary={time ? "시간 없음" : "날짜 없음"}
          cancel={close} error="" waiting={false}
          confirm={() => {
            if (owner !== id.current) return;
            close();
            update("");
          }}
        >
          <AppText>선택을 누르면 기존 값을 지워요.</AppText>
        </DaysPickerModal>
      ) : (
        <PickerDialog
          {...props}
          mode={time ? "time" : "date"}
          cancel={close}
        />
      ))}
    </View>
  );
}

export function DaysDateTimePicker({ date, time }: { date: Props; time?: Props }) {
  return (
    <Row style={{ flexWrap: "wrap" }}>
      <PickerField inline {...date} />
      {time && <PickerField inline time {...time} />}
    </Row>
  );
}
