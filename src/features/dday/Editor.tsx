import { isAnniversary } from "../../../supabase/functions/_shared/anniversary";
import { shiftDay, validDay } from "@/utils/dates";
import { useCalendar } from "../calendar/Store";
import { PickerField } from "@/components/PickerField";
import { useState, useEffect } from "react";
import { Pressable, View } from "react-native";
import Feather from "@expo/vector-icons/Feather";
import {
  Row,
  AppText,
  AppButton,
  AppCard,
  AppSwitch,
  AppIconButton,
  SectionHeader,
  ErrorState,
} from "@/components";
import { useTheme } from "@/theme";
import { swatches, inkColors } from "@/theme/tokens";
import { Field, Choices } from "../calendar/Inputs";
import { categories, type DayItem } from "@/services/dday/model";
import { pickPhoto, type Photo } from "@/services/dday/images";

function Toggle({
  label,
  value,
  change,
}: {
  label: string;
  value: boolean;
  change: (v: boolean) => void;
}) {
  return (
    <Row>
      <AppText variant="large" style={{ flex: 1 }}>
        {label}
      </AppText>
      <AppSwitch
        accessibilityLabel={label}
        value={value}
        onValueChange={change}
      />
    </Row>
  );
}
function Step({
  title,
  n,
  min,
  max,
  update,
}: {
  title: string;
  n: number;
  min: number;
  max: number;
  update: (v: number) => void;
}) {
  return (
    <Row>
      <AppText style={{ flex: 1 }}>
        {title} {n}%
      </AppText>
      <AppIconButton
        icon="minus"
        label={title + " 감소"}
        onPress={n > min ? () => update(Math.max(min, n - 10)) : undefined}
      />
      <AppIconButton
        icon="plus"
        label={title + " 증가"}
        onPress={n < max ? () => update(Math.min(max, n + 10)) : undefined}
      />
    </Row>
  );
}
export function Editor({
  d,
  patch,
  custom,
  numbers,
  photo,
  changePhoto,
  waiting,
  pending,
  picking,
  more,
  expand,
}: {
  pending?: Promise<Photo | undefined>;
  picking: (task?: Promise<Photo | undefined>) => void;
  more: boolean;
  expand: (value: boolean) => void;
  d: DayItem;
  patch: (p: Partial<DayItem>) => void;
  custom: string;
  numbers: (s: string) => void;
  photo?: Photo;
  changePhoto: (p?: Photo) => void;
  waiting: (v: boolean) => void;
}) {
  const { colors } = useTheme();
  const { zone } = useCalendar();

  const [problem, warn] = useState("");
  const [manual, manualCategory] = useState(!categories.includes(d.category));
  const category = manual ? "사용자 지정" : d.category;
  function browse() {
    waiting(true);
    warn("");
    const job = pickPhoto();
    void job.catch(() => {});
    picking(job);
  }
  useEffect(() => {
    if (!pending) return;
    let active = true;
    pending
      .then(
        (p) => {
          if (active && p) {
            changePhoto(p);
            patch({ background_image_path: null });
          }
        },
        (e) => {
          if (active)
            warn(
              e instanceof Error && /^(사진|20MB|JPG)/.test(e.message)
                ? e.message
                : "사진을 가져오지 못했어요. 다른 사진을 선택해 주세요.",
            );
        },
      )
      .finally(() => {
        if (active) {
          waiting(false);
          picking(undefined);
        }
      });
    return () => {
      active = false;
    };
  }, [pending]);
  return (
    <>
      <Field
        label="제목"
        value={d.title}
        update={(title) => patch({ title })}
        maxLength={80}
        placeholder="기억하고 싶은 순간"
      />
      <View style={{ gap: 8 }}>
        <AppText>카테고리</AppText>
        <Choices
          items={Object.fromEntries(categories.map((c) => [c, c]))}
          value={category}
          select={(c) => {
            manualCategory(c === "사용자 지정");
            const anniversary = isAnniversary(c);
            patch({
              category: c === "사용자 지정" ? "" : c,
              ...(!d.revision && d.background_color === swatches[0]
                ? {
                    background_color:
                      swatches[
                        anniversary
                          ? 1
                          : c === "생일"
                            ? 2
                            : c === "여행"
                              ? 3
                              : c === "운동"
                                ? 4
                                : c === "목표"
                                  ? 5
                                  : 0
                      ],
                  }
                : {}),
              ...(c === "여행" && d.icon === "♡" ? { icon: "✈" } : {}),
              ...(anniversary
                ? {
                    calculation_type: "inclusive",
                    annual: true,
                    auto_days: true,
                    icon: "♡",
                    start_date: null,
                  }
                : c === "생일"
                  ? {
                      calculation_type: "down",
                      annual: true,
                      auto_days: false,
                      icon: "🎂",
                    }
                  : {}),
            });
          }}
        />
        {category === "사용자 지정" && (
          <Field
            label="카테고리 이름"
            value={d.category}
            update={(category) => patch({ category })}
            maxLength={24}
          />
        )}
      </View>
      <PickerField
        zone={zone}
        min={validDay(d.start_date) ? shiftDay(d.start_date, 1) : undefined}
        label="기준 날짜"
        value={d.target_date}
        update={(target_date) => patch({ target_date })}
      />
      <AppCard>
        <SectionHeader>날짜 계산</SectionHeader>
        <Choices
          items={{ down: "카운트다운", up: "경과 일수" }}
          value={d.calculation_type === "down" ? "down" : "up"}
          select={(v) =>
            patch({
              calculation_type: v === "down" ? "down" : "elapsed",
              start_date: null,
            })
          }
        />
        {d.calculation_type === "down" ? (
          <PickerField
            zone={zone}
            clearable
            max={
              validDay(d.target_date) ? shiftDay(d.target_date, -1) : undefined
            }
            label="진행률 시작일 (선택)"
            value={d.start_date ?? ""}
            update={(v) => patch({ start_date: v || null })}
          />
        ) : (
          <Toggle
            label="시작일을 1일로 포함"
            value={d.calculation_type === "inclusive"}
            change={(v) =>
              patch({ calculation_type: v ? "inclusive" : "elapsed" })
            }
          />
        )}
        <Toggle
          label="매년 반복"
          value={d.annual}
          change={(annual) => patch({ annual })}
        />
        {d.annual && d.target_date.endsWith("-02-29") && (
          <>
            <AppText>평년의 기념일</AppText>
            <Choices
              items={{ feb28: "2월 28일", mar01: "3월 1일" }}
              value={d.leap_day_policy}
              select={(v) =>
                patch({ leap_day_policy: v as DayItem["leap_day_policy"] })
              }
            />
          </>
        )}
      </AppCard>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: more }}
        onPress={() => expand(!more)}
      >
        <Row style={{ minHeight: 48 }}>
          <AppText variant="h3" style={{ flex: 1 }}>
            추가 설정
          </AppText>
          <AppText style={{ color: colors.muted }}>
            꾸미기 · 기념일 · 메모
          </AppText>
          <Feather
            name={more ? "chevron-up" : "chevron-down"}
            color={colors.primary}
            size={20}
          />
        </Row>
      </Pressable>
      {more && (
        <>
          <AppCard>
            <Toggle
              label="대표 디데이"
              value={d.is_featured}
              change={(is_featured) => patch({ is_featured })}
            />
            <Toggle
              label="상단 고정"
              value={d.is_pinned}
              change={(is_pinned) => patch({ is_pinned })}
            />
            <Toggle
              label="Calendar에 표시"
              value={d.show_in_calendar}
              change={(show_in_calendar) => patch({ show_in_calendar })}
            />
            <Toggle
              label="자동 기념일"
              value={d.auto_days}
              change={(auto_days) => patch({ auto_days })}
            />
            {d.auto_days && (
              <AppText style={{ color: colors.muted }}>
                7일, 30일, 50일, 150일과 매 100일을 기념해요.
              </AppText>
            )}
            <Field
              label="직접 지정한 기념일 (일)"
              value={custom}
              update={numbers}
              placeholder="예) 14, 77, 365"
            />
          </AppCard>
          <AppCard>
            <SectionHeader>카드 꾸미기</SectionHeader>
            <Choices
              items={Object.fromEntries(
                ["♡", "✈", "🎂", "🌷", "⭐", "🎯"].map((i) => [i, i]),
              )}
              value={d.icon}
              select={(icon) => patch({ icon })}
            />
            <Field
              label="아이콘 또는 이모지"
              value={d.icon}
              update={(icon) => patch({ icon })}
              maxLength={24}
            />
            <Row style={{ gap: 0, flexWrap: "wrap" }}>
              {swatches.map((c, i) => (
                <Pressable
                  key={c}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: c === d.background_color }}
                  accessibilityLabel={
                    [
                      "오렌지",
                      "로즈",
                      "라벤더",
                      "스카이",
                      "민트",
                      "옐로",
                      "코랄",
                    ][i]
                  }
                  onPress={() => patch({ background_color: c })}
                  style={{
                    width: 48,
                    height: 48,
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <View
                    style={{
                      backgroundColor: c,
                      width: 35,
                      height: 35,
                      borderRadius: 18,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {c === d.background_color && (
                      <Feather name="check" size={18} color={inkColors.dark} />
                    )}
                  </View>
                </Pressable>
              ))}
            </Row>
            <Field
              label="배경색"
              value={d.background_color}
              update={(background_color) => patch({ background_color })}
              maxLength={7}
            />
            <AppText>글자색</AppText>
            <Choices
              items={{ auto: "자동", light: "흰색", dark: "검정" }}
              value={d.text_color}
              select={(v) => patch({ text_color: v as DayItem["text_color"] })}
            />
            <AppButton
              label={
                photo || d.background_image_path
                  ? "사진 변경"
                  : "배경 사진 선택"
              }
              onPress={browse}
            />
            {!!problem && <ErrorState message={problem} />}
            {(photo || d.background_image_path) && (
              <>
                <Step
                  title="확대"
                  n={d.zoom}
                  min={100}
                  max={300}
                  update={(zoom) => patch({ zoom })}
                />
                <Step
                  title="가로 위치"
                  n={d.x}
                  min={0}
                  max={100}
                  update={(x) => patch({ x })}
                />
                <Step
                  title="세로 위치"
                  n={d.y}
                  min={0}
                  max={100}
                  update={(y) => patch({ y })}
                />
                <Step
                  title="오버레이"
                  n={d.image_overlay}
                  min={0}
                  max={100}
                  update={(image_overlay) => patch({ image_overlay })}
                />
                <AppButton
                  label="사진 제거"
                  onPress={() => {
                    changePhoto();
                    patch({ background_image_path: null });
                  }}
                />
              </>
            )}
          </AppCard>
          <Field
            label="메모"
            value={d.description}
            update={(description) => patch({ description })}
            multiline
            maxLength={2000}
          />
        </>
      )}
    </>
  );
}
