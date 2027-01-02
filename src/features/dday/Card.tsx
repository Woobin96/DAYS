import { useState, useEffect } from "react";
import { Pressable, View, StyleSheet } from "react-native";
import { Image } from "expo-image";
import Feather from "@expo/vector-icons/Feather";
import { AppText, Row } from "@/components";
import { inkColors, radius } from "@/theme/tokens";
import { distance } from "@/services/dday/calculate";
import type { CardData, DayItem, Layout } from "@/services/dday/model";
import { useTheme } from "@/theme";
import { usePage } from "@/components/Layout";
import { useDays } from "./Store";

function PhotoLayer({ item, local }: { item: DayItem; local?: string }) {
  const { repo } = useDays();
  const path = item.background_image_path;
  const [uri, set] = useState<string>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!path || local) return;
    let active = true;
    repo
      .image(path, attempt > 0)
      .then((url) => {
        if (active) set(url);
      })
      .catch(() => {
        if (active) set(undefined);
      });
    return () => {
      active = false;
    };
  }, [path, local, repo, attempt]);
  const source = local ?? uri;
  const size = item.zoom;
  return source ? (
    <Image
      source={source}
      cachePolicy="none"
      contentFit="cover"
      contentPosition={{
        left: (item.x + "%") as `${number}%`,
        top: (item.y + "%") as `${number}%`,
      }}
      onError={() => {
        if (!attempt) retry(1);
      }}
      style={{
        position: "absolute",
        width: `${size}%`,
        height: `${size}%`,
        left: `${((100 - size) * item.x) / 100}%`,
        top: `${((100 - size) * item.y) / 100}%`,
      }}
    />
  ) : null;
}
function autoInk(bg: string) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(bg.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.19 ? "dark" : "light";
}
export function DayCard({
  card,
  layout = "large",
  local,
  preview = false,
  hero = false,
  home = false,
}: {
  card: CardData;
  layout?: Layout;
  local?: string;
  preview?: boolean;
  hero?: boolean;
  home?: boolean;
}) {
  const { colors } = useTheme();
  const page = usePage();
  const { open, today } = useDays();
  const { item: d, value, next, progress } = card;
  const photo = !!(local || d.background_image_path);
  const auto = autoInk(d.background_color);
  const tone =
    d.text_color === "auto" ? (photo ? "light" : auto) : d.text_color;
  const plain =
    !home &&
    !hero &&
    !preview &&
    !photo &&
    layout !== "large" &&
    d.text_color === "auto";
  const color = plain ? colors.text : inkColors[tone];
  const strip = layout === "list",
    small = layout === "grid",
    big = !strip && !small;
  const size = home ? 34 : hero ? 56 : big ? 40 : strip ? 24 : 32;
  const count = (
    <AppText
      variant="display"
      numberOfLines={1}
      adjustsFontSizeToFit
      style={{
        fontSize: small && value.length > 7 ? 21 : size,
        lineHeight: size * 1.26,
        letterSpacing: -1.2,
        color,
        flexShrink: 1,
        fontVariant: ["tabular-nums"],
      }}
    >
      {value}
    </AppText>
  );
  return (
    <Pressable
      accessibilityRole={preview ? undefined : "button"}
      disabled={preview}
      onPress={() => open(d)}
      style={({ pressed }) => ({
        opacity: pressed ? 0.86 : 1,
        padding: hero ? 24 : big ? 20 : 16,
        paddingHorizontal: strip && plain ? 0 : undefined,
        backgroundColor: plain
          ? strip
            ? colors.background
            : colors.surface
          : d.background_color,
        borderBottomWidth: plain && strip ? 1 : 0,
        borderColor: colors.border,
        borderRadius: strip && plain ? 0 : radius.card,
        overflow: "hidden",
        gap: hero ? 16 : 8,
        flexGrow: 1,
        justifyContent: "space-between",
        minHeight: hero ? 224 : big ? 176 : small ? 156 : 88,
      })}
    >
      {photo && (
        <PhotoLayer key={d.background_image_path} item={d} local={local} />
      )}
      {!plain && (photo || auto !== tone) && (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor:
                tone === "light" ? inkColors.dark : inkColors.light,
              opacity: photo ? 0.58 + 0.003 * d.image_overlay : 0.67,
            },
          ]}
        />
      )}
      <Row style={{ gap: 8 }}>
        {plain && (
          <View
            style={{
              height: 16,
              width: 4,
              borderRadius: 2,
              backgroundColor: d.background_color,
            }}
          />
        )}
        {hero && !page.compact && (
          <AppText variant="label" style={{ color }}>
            {d.is_featured ? "대표" : "주요"} 디데이
          </AppText>
        )}
        <AppText
          variant="large"
          numberOfLines={1}
          style={{ color, flexShrink: 1 }}
        >
          {d.icon}
        </AppText>
        <AppText variant="caption" numberOfLines={1} style={{ color, flex: 1 }}>
          {d.category}
        </AppText>
        {d.is_featured && (
          <Feather
            name="star"
            color={color}
            size={16}
            accessibilityLabel="대표"
          />
        )}
        {d.is_pinned && (
          <Feather
            name="bookmark"
            color={color}
            size={16}
            accessibilityLabel="상단 고정"
          />
        )}
        {big && !preview && (
          <Feather name="arrow-up-right" color={color} size={18} />
        )}
      </Row>
      <View
        style={{
          gap: 4,
          flexDirection: strip && !page.compact ? "row" : "column",
          alignItems: strip && !page.compact ? "center" : "stretch",
        }}
      >
        {!strip && count}
        <View style={{ flex: strip && !page.compact ? 1 : undefined, gap: 4 }}>
          <AppText
            variant={big ? "h2" : "large"}
            numberOfLines={preview ? 1 : 2}
            style={{ color }}
          >
            {d.title}
          </AppText>
          <AppText
            variant={big ? "body" : "caption"}
            style={{ color: plain ? colors.muted : color }}
          >
            {d.target_date.replaceAll("-", ". ")}
          </AppText>
        </View>
        {strip && count}
      </View>
      {big && next && (
        <Row style={{ flexWrap: "wrap", gap: 4 }}>
          <AppText style={{ color, flexGrow: 1 }}>
            {next.label === "기준일" ? "기준일까지" : "다음 " + next.label}
          </AppText>
          <AppText variant="large" style={{ color }}>
            {distance(today, next.date).toLocaleString("ko-KR")}일 후
          </AppText>
        </Row>
      )}
      {big && progress !== undefined && (
        <View
          accessibilityRole="progressbar"
          accessibilityValue={{
            min: 0,
            max: 100,
            now: Math.round(progress * 100),
          }}
          style={{ backgroundColor: color + "35", borderRadius: 3, height: 5 }}
        >
          <View
            style={{
              width: `${progress * 100}%`,
              backgroundColor: color,
              height: 5,
              borderRadius: 3,
            }}
          />
        </View>
      )}
    </Pressable>
  );
}
