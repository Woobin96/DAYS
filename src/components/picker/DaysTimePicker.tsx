import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { AppText } from "@/components";
import { useTheme } from "@/theme";
import { clockValue, pad, snapIndex, wheelHour } from "@/utils/picker";

const row = 48;
type Column = "period" | "hour" | "minute";
const periods = ["오전", "오후"];
const minutes = Array.from({ length: 60 }, (_, n) => pad(n));
const hours24 = minutes.slice(0, 24);
const hours12 = Array.from({ length: 12 }, (_, n) => pad(n + 1));

function Wheel({ label, options, index, select, moving }: {
  label: string;
  options: string[];
  index: number;
  select: (i: number) => void;
  moving: (busy: boolean) => void;
}) {
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const radius = height < 650 ? 1 : 2;
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const dragging = useRef(false);
  const animating = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [focus, highlight] = useState(index);
  const target = useRef(index);
  const initial = useRef({ x: 0, y: index * row });
  const settled = useRef(index);
  function align() {
    if (!dragging.current && !animating.current)
      ref.current?.scrollTo({ y: target.current * row, animated: false });
  }
  useEffect(() => () => clearTimeout(timer.current), []);

  function finish(i: number) {
    clearTimeout(timer.current);
    target.current = i;
    highlight(i);
    ref.current?.scrollTo({ y: i * row, animated: false });
    if (i !== settled.current) {
      settled.current = i;
      select(i);
    }
    moving(false);
  }
  function track(offset: number) {
    target.current = snapIndex(offset, row, options.length);
    highlight(target.current);
    clearTimeout(timer.current);
    if (!dragging.current) {
      if (!animating.current && Math.abs(offset - settled.current * row) < 0.5) {
        moving(false);
        return;
      }
      moving(true);
      // Native momentum events may be omitted on a slow drag or web scroll.
      timer.current = setTimeout(() => {
        if (!dragging.current) {
          animating.current = false;
          finish(target.current);
        }
      }, 160);
    }
  }
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
      <AppText variant="caption" style={{ textAlign: "center", color: colors.muted }}>
        {label}
      </AppText>
      <View style={{ height: (radius * 2 + 1) * row }}>
        <View pointerEvents="none" style={{
          position: "absolute", top: radius * row, left: 0, right: 0,
          height: row, borderRadius: 14, backgroundColor: colors.primary + "20",
          borderWidth: 1, borderColor: colors.primary + "66",
        }} />
        <ScrollView
          ref={ref}
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingVertical: radius * row }}
          contentOffset={initial.current}
          onLayout={align}
          onContentSizeChange={align}
          snapToInterval={row}
          decelerationRate="fast"
          bounces={false}
          overScrollMode="never"
          scrollEventThrottle={16}
          onScrollBeginDrag={() => {
            clearTimeout(timer.current);
            dragging.current = true;
            moving(true);
          }}
          onScroll={(e) => track(e.nativeEvent.contentOffset.y)}
          onScrollEndDrag={(e) => {
            dragging.current = false;
            track(e.nativeEvent.contentOffset.y);
          }}
          onMomentumScrollBegin={() => { animating.current = true; moving(true); }}
          onMomentumScrollEnd={(e) => {
            animating.current = false;
            if (!dragging.current)
              finish(snapIndex(e.nativeEvent.contentOffset.y, row, options.length));
          }}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ text: options[index] }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={({ nativeEvent }) => {
            finish(Math.max(0, Math.min(options.length - 1,
              index + (nativeEvent.actionName === "increment" ? 1 : -1))));
          }}
        >
          {options.map((item, i) => (
            <Pressable
              key={item}
              accessible={false}
              onPress={() => finish(i)}
              style={{ height: row, alignItems: "center", justifyContent: "center" }}
            >
              <AppText
                variant={focus === i ? "h2" : "h3"}
                maxFontSizeMultiplier={1.35}
                style={{
                  color: focus === i ? colors.primary : colors.muted,
                  opacity: Math.abs(i - focus) > 1 ? 0.45 : 1,
                  fontVariant: ["tabular-nums"],
                }}
              >{item}</AppText>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

export function DaysTimePicker({ time, hour12, change, moving }: {
  time: string;
  hour12: boolean;
  change: (transform: (old: string) => string) => void;
  moving: (column: Column, busy: boolean) => void;
}) {
  const [h, m] = time.split(":").map(Number);
  function choose(column: Column, index: number) {
    change((old) => {
      const [hour, minute] = old.split(":").map(Number);
      return clockValue(
        column === "hour" ? index + Number(hour12) : wheelHour(hour, hour12),
        column === "minute" ? index : minute,
        hour12 ? (column === "period" ? index : Math.floor(hour / 12)) : undefined,
      );
    });
  }
  function column(key: Column, label: string, options: string[], index: number) {
    return <Wheel key={key} label={label} options={options} index={index}
      moving={(busy) => moving(key, busy)} select={(i) => choose(key, i)} />;
  }
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {hour12 && column("period", "오전·오후", periods, Number(h >= 12))}
      {column("hour", "시", hour12 ? hours12 : hours24, wheelHour(h, hour12) - Number(hour12))}
      {column("minute", "분", minutes, m)}
    </View>
  );
}
