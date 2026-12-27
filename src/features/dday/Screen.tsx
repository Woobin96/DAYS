import { useTabInset } from "@/navigation/TabLayout";
import { Companion } from "../friends/Sprite";
import { AppFab, fabClearance } from "@/components/AppFab";
import { useMemo, useRef, useState, useEffect } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Feather from "@expo/vector-icons/Feather";
import {
  AppText,
  Row,
  AppIconButton,
  AppButton,
  AppCard,
  AppChip,
  AppSkeleton,
  AppTextInput,
  ErrorState,
} from "@/components";
import { useTheme } from "@/theme";
import {
  views,
  orders,
  filters,
  type Layout,
  type CardData,
} from "@/services/dday/model";
import { selectCards } from "@/services/dday/calculate";
import { DayCard } from "./Card";
import { FirstDay } from "./Featured";
import { useGoogle } from "../google/Store";
import { messages } from "@/services/google/model";
import { useDays } from "./Store";

function SortRow({
  card,
  index,
  move,
  up,
  down,
  hold,
}: {
  card: CardData;
  index: number;
  move: (from: number, to: number) => void;
  up: boolean;
  down: boolean;
  hold: (active: boolean) => void;
}) {
  const { colors } = useTheme();
  const drag = useRef({ y: 0, height: 150, armed: false });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [dy, shift] = useState<number | null>(null);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );
  function finish(cancel = false) {
    clearTimeout(timer.current);
    if (!cancel && drag.current.armed && dy !== null)
      move(index, index + Math.round(dy / drag.current.height));
    drag.current.armed = false;
    shift(null);
    hold(false);
  }
  return (
    <View
      onLayout={(e) => (drag.current.height = e.nativeEvent.layout.height)}
      style={{
        paddingBottom: 12,
        opacity: dy !== null ? 0.72 : 1,
        transform: [{ translateY: dy ?? 0 }],
      }}
    >
      <DayCard card={card} layout="list" />
      <Row style={{ gap: 0 }}>
        <View
          accessibilityLabel="길게 눌러 순서 변경"
          style={{
            flex: 1,
            minHeight: 48,
            justifyContent: "center",
            ...Platform.select({ web: { touchAction: "none" as const } }),
          }}
          onStartShouldSetResponder={() => true}
          onResponderTerminationRequest={() => !drag.current.armed}
          onResponderGrant={(e) => {
            drag.current.y = e.nativeEvent.pageY;
            timer.current = setTimeout(() => {
              drag.current.armed = true;
              hold(true);
              shift(0);
            }, 320);
          }}
          onResponderMove={(e) => {
            if (drag.current.armed) shift(e.nativeEvent.pageY - drag.current.y);
          }}
          onResponderRelease={() => finish()}
          onResponderTerminate={() => finish(true)}
        >
          <Row>
            <Feather name="menu" size={18} color={colors.primary} />
            <AppText
              selectable={false}
              style={{ color: colors.muted, flexShrink: 1 }}
            >
              길게 눌러 이동
            </AppText>
          </Row>
        </View>
        <AppIconButton
          icon="arrow-up"
          label={card.item.title + " 위로"}
          onPress={up ? () => move(index, index - 1) : undefined}
        />
        <AppIconButton
          icon="arrow-down"
          label={card.item.title + " 아래로"}
          onPress={down ? () => move(index, index + 1) : undefined}
        />
      </Row>
    </View>
  );
}
export default function Dday() {
  const inset = useTabInset();
  const { colors } = useTheme();
  const {
    items,
    failed,
    load,
    layout,
    order,
    sort,
    view,
    create,
    cards,
    hero,
    today,
    reorder,
  } = useDays();
  const google = useGoogle();
  const waiting = google.state.dayLinks?.filter((l) => l.pending).length || 0;
  const removing =
    google.state.dayLinks?.filter((l) => l.pending && l.removing).length ?? 0;
  const issue = google.state.daySetupError ? "setup" : google.dayError;
  const { width, fontScale } = useWindowDimensions();
  const [search, show] = useState(false),
    [query, input] = useState(""),
    [filter, choose] = useState("전체");
  const [panel, toggle] = useState<"sort" | "view" | null>(null);

  const [drag, hold] = useState(false);
  const [editing, arrange] = useState(false);
  const [error, fail] = useState(false);
  const lock = useRef(false);
  const cols =
    !editing && layout === "grid" && width / fontScale >= 350 ? 2 : 1;
  const data = useMemo(
    () => selectCards(cards, today, query, filter, order),
    [cards, today, query, filter, order],
  );
  async function move(from: number, to: number) {
    if (lock.current) return;
    const pinned = data[from].item.is_pinned;
    const first = data.findIndex((c) => c.item.is_pinned === pinned);
    const last =
      first + data.filter((c) => c.item.is_pinned === pinned).length - 1;
    const target = Math.min(last, Math.max(first, to));
    if (from === target) return;
    const ids = data.map((c) => c.item.id);
    ids.splice(target, 0, ids.splice(from, 1)[0]);
    lock.current = true;
    fail(false);
    try {
      await reorder(ids);
    } catch {
      fail(true);
    } finally {
      lock.current = false;
    }
  }
  function edit() {
    input("");
    choose("전체");
    sort(orders[5]);
    arrange(true);
    toggle(null);
    show(false);
  }
  const changeView = () => toggle(panel === "view" ? null : "view");
  const header = (
    <View style={{ gap: 16, marginBottom: 8 }}>
      <View>
        <Row style={{ gap: 0 }}>
          <AppText
            variant="display"
            accessibilityRole="header"
            style={{ flex: 1, letterSpacing: -1 }}
          >
            D-Day
            <AppText variant="display" style={{ color: colors.primary }}>
              .
            </AppText>
          </AppText>
          {editing ? (
            <AppButton
              label="완료"
              onPress={() => {
                arrange(false);
                fail(false);
              }}
            />
          ) : (
            <>
              <AppIconButton
                label="디데이 검색"
                icon="search"
                onPress={() => {
                  show(!search);
                  input("");
                }}
              />
              <AppIconButton
                label="보기 방식"
                icon={
                  layout === "grid"
                    ? "grid"
                    : layout === "list"
                      ? "list"
                      : "square"
                }
                onPress={changeView}
              />
              <AppIconButton label="디데이 추가" icon="plus" onPress={create} />
            </>
          )}
        </Row>
        <Row>
          <AppText style={{ color: colors.muted, flex: 1 }}>
            {editing
              ? "고정한 카드는 위쪽에서 순서를 바꿀 수 있어요."
              : "소중한 순간을 기억하세요."}
          </AppText>
          <Companion
            route="/dday"
            pose={
              cards.some((c) => c.today)
                ? "DDAY"
                : items?.length === 0
                  ? "EMPTY"
                  : "IDLE"
            }
          />
        </Row>
      </View>
      {search && (
        <AppTextInput
          autoFocus
          accessibilityLabel="검색어"
          value={query}
          onChangeText={input}
          placeholder="제목, 카테고리, 메모 검색"
        />
      )}
      {panel === "view" && (
        <Row style={{ flexWrap: "wrap" }}>
          {(Object.keys(views) as Layout[]).map((v) => (
            <AppChip
              key={v}
              label={views[v]}
              selected={layout === v}
              onPress={() => {
                view(v);
                toggle(null);
              }}
            />
          ))}
        </Row>
      )}
      {(!!issue ||
        (!!google.state.connection && (waiting > 0 || google.sendingDays))) && (
        <AppCard>
          <AppText variant="large">
            Google Calendar ·{" "}
            {google.sendingDays
              ? "디데이 동기화 중…"
              : waiting
                ? "디데이 " + waiting + "건 대기 중"
                : "디데이 연결 확인 필요"}
          </AppText>
          {removing > 0 && !google.sendingDays && (
            <AppText>
              DAYS에서 삭제한 디데이 {removing}건의 Google Calendar 삭제가 아직
              확인되지 않았어요. 다시 시도해 주세요.
            </AppText>
          )}
          {!!issue && !google.sendingDays && (
            <ErrorState message={messages[issue]} />
          )}
          {!google.sendingDays && (
            <AppButton
              label="Google 동기화 다시 시도"
              onPress={() => void google.flushDays()}
            />
          )}
        </AppCard>
      )}
      {failed && (
        <AppCard>
          <ErrorState message="디데이를 불러오지 못했어요." />
          <AppButton label="다시 시도" onPress={load} />
        </AppCard>
      )}
      {!items && !failed && (
        <AppCard>
          <View style={{ height: 110 }} />
          <AppSkeleton />
          <AppSkeleton />
        </AppCard>
      )}
      {items?.length === 0 && !failed && <FirstDay />}
      {!!items?.length && !editing && (
        <>
          {hero ? (
            <DayCard card={hero} hero />
          ) : (
            <AppCard>
              <AppText>목록에서 대표 디데이를 선택해 보세요.</AppText>
            </AppCard>
          )}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 6 }}
          >
            {filters.map((f) => (
              <AppChip
                key={f}
                label={f}
                selected={filter === f}
                onPress={() => choose(f)}
              />
            ))}
          </ScrollView>
          <Row style={{ flexWrap: "wrap", gap: 8 }}>
            <AppText variant="h3" style={{ flexGrow: 1 }}>
              디데이 {data.length}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="정렬 방식"
              onPress={() => toggle(panel === "sort" ? null : "sort")}
            >
              <Row style={{ minHeight: 48, gap: 6 }}>
                <AppText style={{ color: colors.muted }}>{order}</AppText>
                <Feather name="chevron-down" size={16} color={colors.muted} />
              </Row>
            </Pressable>
            {order === orders[5] && (
              <AppButton label="순서 편집" onPress={edit} />
            )}
          </Row>
          {panel === "sort" && (
            <Row style={{ flexWrap: "wrap", gap: 8 }}>
              {orders.map((o) => (
                <AppChip
                  key={o}
                  selected={order === o}
                  label={o}
                  onPress={() => {
                    sort(o);
                    toggle(null);
                  }}
                />
              ))}
            </Row>
          )}
          {!data.length && <AppText>조건에 맞는 디데이가 없어요.</AppText>}
        </>
      )}
      {error && (
        <ErrorState message="순서를 저장하지 못해 이전 순서를 유지했어요. 다시 이동해 주세요." />
      )}
    </View>
  );
  const showFab = !!items?.length && !editing;
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <View
        style={{ flex: 1, width: "100%", maxWidth: 620, alignSelf: "center" }}
      >
        <FlatList
          style={{ flex: 1 }}
          key={cols}
          numColumns={cols}
          data={data}
          scrollEnabled={!drag}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          contentContainerStyle={{
            padding: 16,
            paddingTop: 12,
            paddingBottom: inset + (showFab ? fabClearance : 16),
          }}
          keyExtractor={(c) => c.item.id}
          renderItem={({ item, index }) =>
            editing ? (
              <SortRow
                card={item}
                index={index}
                move={move}
                hold={hold}
                up={data[index - 1]?.item.is_pinned === item.item.is_pinned}
                down={data[index + 1]?.item.is_pinned === item.item.is_pinned}
              />
            ) : (
              <View
                style={{
                  width: cols === 2 ? "50%" : "100%",
                  paddingBottom: 12,
                  paddingLeft: cols === 2 && index % 2 ? 6 : 0,
                  paddingRight: cols === 2 && !(index % 2) ? 6 : 0,
                }}
              >
                <DayCard card={item} layout={layout} />
              </View>
            )
          }
        />
        {showFab && <AppFab label="새 디데이" outlined onPress={create} />}
      </View>
    </SafeAreaView>
  );
}
