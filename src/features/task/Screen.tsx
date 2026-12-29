import { useRoutine } from "../routine/Store";
import { RoutineScreen, RoutineTabs } from "../routine/Screen";
import { useTabInset } from "@/navigation/TabLayout";
import { TaskGoal } from "../friends/Secrets";
import { AppFab, fabClearance } from "@/components/AppFab";
import { useState, useEffect, useMemo } from "react";
import { Pressable, ScrollView, SectionList, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Feather from "@expo/vector-icons/Feather";
import {
  AppText,
  AppChip,
  AppTextInput,
  AppButton,
  AppIconButton,
  AppSkeleton,
  Row,
} from "@/components";
import { useTheme } from "@/theme";
import { filters, groups, sorts } from "@/services/task/model";
import { TaskFriend } from "../friends/TaskFriend";
import { filterRows, group } from "@/services/task/logic";
import { shiftDay } from "@/utils/dates";
import { useTasks, useTaskRange, useTodayTasks } from "./Store";
import { TaskLine, Progress, TaskFailure } from "./Rows";

function Empty({ add }: { add: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: "center", gap: 8, paddingVertical: 28 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          marginBottom: 8,
        }}
      >
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            backgroundColor: colors.primary,
            justifyContent: "center",
            alignItems: "center",
            transform: [{ rotate: "-9deg" }],
          }}
        >
          <Feather name="check" size={28} color={colors.onPrimary} />
        </View>
        <View style={{ gap: 8 }}>
          {[55, 38].map((width) => (
            <View
              key={width}
              style={{
                width,
                height: 6,
                borderRadius: 3,
                backgroundColor: colors.border,
              }}
            />
          ))}
        </View>
      </View>
      <AppText variant="h2" style={{ textAlign: "center" }}>
        오늘은 어떤 일을 해볼까요?
      </AppText>
      <AppText style={{ color: colors.muted, marginBottom: 8 }}>
        작은 목표부터 시작해 보세요.
      </AppText>
      <AppButton label="+ 할 일 추가" onPress={add} />
    </View>
  );
}
export default function Task() {
  const routine = useRoutine();
  const inset = useTabInset();
  const { colors } = useTheme();
  const {
    today,
    now,
    sort,
    completed,
    preferences,
    lists,
    listError,
    loadLists,
    open,
    create,
    pivot,
    pending,
    waiting,
    jump,
  } = useTasks();
  const [filter, choose] = useState("전체"),
    [list, select] = useState<string>();
  const [search, searching] = useState(false),
    [input, type] = useState(""),
    [query, debounce] = useState("");
  const [options, show] = useState(false);
  const [unfold, expand] = useState(false);
  const anchor = pivot ?? today,
    from = shiftDay(anchor, -30),
    to = shiftDay(anchor, 61);
  const q = useTaskRange(from, to, "all", query.trim());
  const stats = useTodayTasks(today);
  useEffect(() => {
    const timer = setTimeout(() => debounce(input), 220);
    return () => clearTimeout(timer);
  }, [input]);
  useEffect(() => {
    if (list && !lists.some((l) => l.id === list)) select(undefined);
  }, [lists, list]);
  const matched = useMemo(
    () =>
      filterRows(q.rows ?? [], today, now, lists, query, filter, sort, list),
    [q.rows, today, now, lists, query, filter, sort, list],
  );
  useEffect(() => {
    if (q.more && !q.failed && !q.loading && !matched.length) q.more();
  }, [q.more, q.failed, q.loading, matched.length]);
  const sections = useMemo(() => {
    const grouped = new Map<string, typeof matched>();
    for (const r of matched) {
      const name = group(r, today, now);
      if (!grouped.has(name)) grouped.set(name, []);
      grouped.get(name)!.push(r);
    }
    return groups
      .map((title) => {
        const rows = grouped.get(title) ?? [];
        const folded =
          title === "완료" && !completed && !unfold && filter !== "완료";
        return {
          title,
          count: rows.length,
          folded,
          data: folded ? [] : rows,
        };
      })
      .filter((s) => s.count);
  }, [matched, today, now, completed, unfold, filter]);
  const add = () => create(filter === "오늘" ? today : null, list);
  const empty =
    q.rows?.length === 0 &&
    !q.failed &&
    !q.more &&
    !q.loading &&
    !pivot &&
    !query.trim() &&
    filter === "전체" &&
    !listError;
  const header = (
    <View style={{ gap: 14 }}>
      <RoutineTabs />
      <View>
        <Row style={{ gap: 0 }}>
          <AppText
            variant="display"
            accessibilityRole="header"
            style={{ flex: 1, letterSpacing: -1 }}
          >
            Task
            <AppText variant="display" style={{ color: colors.primary }}>
              .
            </AppText>
          </AppText>
          <AppIconButton
            icon="search"
            label="할 일 검색"
            onPress={() => {
              searching(!search);
              type("");
            }}
          />
          <AppIconButton
            icon="sliders"
            label="정렬 및 보기"
            onPress={() => show(!options)}
          />
          <AppIconButton icon="plus" label="할 일 추가" onPress={add} />
        </Row>
        <AppText style={{ color: colors.muted }}>오늘도 한 걸음씩.</AppText>
      </View>
      {search && (
        <AppTextInput
          autoFocus
          accessibilityLabel="할 일 검색어"
          value={input}
          onChangeText={type}
          placeholder="제목, 메모, 목록, 하위 할 일"
        />
      )}
      {options && (
        <View style={{ gap: 8 }}>
          <Row style={{ gap: 6, flexWrap: "wrap" }}>
            {sorts.map((s) => (
              <AppChip
                key={s}
                label={s}
                selected={s === sort}
                onPress={() => preferences(s, completed)}
              />
            ))}
          </Row>
          <AppChip
            label={completed ? "완료 항목 펼쳐 보기" : "완료 항목 접어 보기"}
            selected={completed}
            onPress={() => {
              preferences(sort, !completed);
              expand(false);
            }}
          />
        </View>
      )}
      <View
        style={{
          padding: 18,
          borderRadius: 20,
          backgroundColor: colors.surface,
        }}
      >
        {stats.rows ? (
          <Row>
            <View style={{ flex: 1 }}>
              <Progress rows={stats.rows} day={today} />
            </View>
            <TaskFriend rows={stats.rows} day={today} more={!!stats.more} />
          </Row>
        ) : stats.failed ? null : (
          <>
            <AppSkeleton />
            <AppSkeleton />
          </>
        )}
        {stats.failed && <TaskFailure retry={stats.retry} />}
        <TaskGoal pending={!!pending?.data?.completed_at || waiting} />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 6 }}
      >
        {filters.map((f) => (
          <AppChip
            key={f}
            label={f}
            selected={filter === f}
            onPress={() => {
              choose(f);
              if (f === "오늘") jump(undefined);
            }}
          />
        ))}
      </ScrollView>
      <Row style={{ gap: 4 }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ alignItems: "center", gap: 16 }}
        >
          {[
            { id: "", name: "모든 목록", icon: "", color: "primary" as const },
            ...lists,
          ].map((l) => {
            const selected = (list ?? "") === l.id;
            return (
              <Pressable
                key={l.id}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => select(l.id || undefined)}
                style={{
                  minHeight: 48,
                  justifyContent: "center",
                  borderBottomWidth: 2,
                  borderColor: selected ? colors.primary : colors.background,
                }}
              >
                <AppText
                  variant={selected ? "large" : "body"}
                  style={{ color: selected ? colors.text : colors.muted }}
                >
                  <AppText style={{ color: colors[l.color] }}>{l.icon}</AppText>
                  {l.icon ? " " : ""}
                  {l.name}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
        <AppIconButton
          icon="folder-plus"
          label="목록 관리"
          onPress={() => open({ kind: "lists" })}
        />
      </Row>
      {listError && <TaskFailure retry={loadLists} />}
      {q.failed && <TaskFailure retry={q.retry} />}
      {!q.rows && q.loading && (
        <>
          <AppSkeleton />
          <AppSkeleton />
        </>
      )}
    </View>
  );
  if (routine.active) return <RoutineScreen />;
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <View
        style={{ flex: 1, width: "100%", maxWidth: 680, alignSelf: "center" }}
      >
        <SectionList
          style={{ flex: 1 }}
          sections={sections}
          keyExtractor={(row) => row.key}
          ListHeaderComponent={header}
          stickySectionHeadersEnabled={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            padding: 18,
            paddingTop: 12,
            paddingBottom: inset + (empty ? 32 : fabClearance),
          }}
          renderSectionHeader={({ section }) => (
            <Pressable
              disabled={section.title !== "완료" || filter === "완료"}
              accessibilityRole={section.title === "완료" ? "button" : "header"}
              onPress={() => {
                if (completed) preferences(sort, false);
                expand(section.folded);
              }}
            >
              <Row style={{ gap: 8, minHeight: 48 }}>
                <AppText
                  variant="h3"
                  style={{
                    color:
                      section.title === "마감일 지남"
                        ? colors.error
                        : colors.text,
                  }}
                >
                  {section.title}
                </AppText>
                <AppText style={{ color: colors.muted }}>
                  {section.count}
                </AppText>
                {section.title === "완료" && filter !== "완료" && (
                  <Feather
                    name={section.folded ? "chevron-down" : "chevron-up"}
                    size={18}
                    color={colors.muted}
                  />
                )}
              </Row>
            </Pressable>
          )}
          renderItem={({ item }) => <TaskLine item={item} />}
          ListEmptyComponent={
            empty ? (
              <Empty add={add} />
            ) : q.rows && !q.failed && !q.loading && !q.more ? (
              <AppText style={{ paddingVertical: 24, color: colors.muted }}>
                표시할 할 일이 없어요.
              </AppText>
            ) : undefined
          }
          ListFooterComponent={
            <View style={{ gap: 8, marginTop: 12 }}>
              {q.more && (
                <AppButton
                  label="할 일 더 불러오기"
                  onPress={q.loading ? undefined : q.more}
                />
              )}
              {q.rows && (
                <Row style={{ gap: 2 }}>
                  <AppIconButton
                    label="이전 반복 기간"
                    icon="chevron-left"
                    onPress={() => jump(shiftDay(anchor, -91))}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="오늘 기준으로 복귀"
                    onPress={() => jump(undefined)}
                    style={{ flex: 1, minHeight: 48, justifyContent: "center" }}
                  >
                    <AppText
                      variant="caption"
                      style={{ textAlign: "center", color: colors.muted }}
                    >
                      반복 범위 · {from} ~ {shiftDay(to, -1)}
                    </AppText>
                  </Pressable>
                  <AppIconButton
                    label="다음 반복 기간"
                    icon="chevron-right"
                    onPress={() => jump(shiftDay(anchor, 91))}
                  />
                </Row>
              )}
            </View>
          }
        />
        {!empty && <AppFab label="빠른 할 일 추가" onPress={add} />}
      </View>
    </SafeAreaView>
  );
}
