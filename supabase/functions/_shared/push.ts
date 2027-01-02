import { channel, type Notice, type Preferences } from "./plan.ts";
import type { Artwork } from "./friends-push.ts";

export const variants = [
  "text",
  "emoji",
  "friend",
  "combined",
  "dday",
  "anniversary",
] as const;
export type Variant = (typeof variants)[number];
export function hasEmoji(title: string) {
  return /[\p{Extended_Pictographic}\p{Regional_Indicator}]|[0-9#*]\uFE0F?\u20E3/u.test(
    title,
  );
}

function calendarEmoji(category: string) {
  switch (category.trim().toLowerCase()) {
    case "trip":
    case "travel":
    case "여행":
      return "✈️";
    case "hospital":
    case "병원":
    case "진료":
      return "🏥";
    case "housing":
    case "청약":
    case "주택청약":
      return "🏠";
    case "work":
    case "업무":
      return "💼";
    default:
      return "📅";
  }
}

type Message = Pick<
  Notice,
  "kind" | "source" | "calendar_id" | "title" | "detail"
>;
export function message(n: Message, hidden: boolean, category = "") {
  if (hidden) return { title: "DAYS", body: "알림이 있습니다." };
  const shared = n.calendar_id.startsWith("our:");
  let icon = calendarEmoji(category);
  let title = n.title;
  let body = n.detail;
  if (n.kind === "dday") {
    const birthday = n.detail === "생일";
    const single = n.detail === "D-Day";
    icon = shared ? "💛" : birthday ? "🎂" : single ? "⏳" : "🎉";
    title = single
      ? "D-Day 도착!"
      : birthday
        ? "생일 알림"
        : shared && n.detail.endsWith("주년")
          ? "우리의 " + n.detail
          : n.detail;
    body = birthday
      ? n.title.endsWith("생일")
        ? "오늘은 " + n.title + "이에요."
        : "오늘은 " + n.title + "님의 생일이에요."
      : single
        ? "오늘은 " + n.title + " 당일이에요."
        : n.title + " · 오늘은 " + n.detail + "이에요.";
  } else if (n.kind === "task") {
    const routine = n.source.startsWith("routine:");
    icon = routine ? "🔔" : "📝";
    if (!shared || routine) {
      title = routine ? "오늘의 루틴" : "할 일 알림";
      body = n.title + " · " + n.detail;
    }
  }
  if (hasEmoji(n.title)) {
    // Keep the original emoji in the visible title exactly once.
    if (title !== n.title)
      body = n.kind === "dday" ? title : title + " · " + n.detail;
    title = n.title;
  } else title = icon + " " + title;
  return { title, body };
}

export function testMessage(variant: Variant, id: string) {
  const label = "서버 푸시 테스트";
  const sample = variant === "dday" || variant === "anniversary";
  const result = message(
    {
      kind: sample ? "dday" : "calendar",
      calendar_id: "",
      source: "test",
      title: label,
      detail: variant === "dday" ? "D-Day" : sample ? "100일 기념일" : label,
    },
    false,
  );
  return {
    title: variant === "text" || variant === "friend" ? "DAYS" : result.title,
    body: result.body + " · " + id.slice(0, 8),
  };
}

export function packet(
  p: Preferences,
  token: string,
  text: { title: string; body: string },
  data: Record<string, unknown>,
  image?: Artwork,
) {
  return {
    ...image,
    to: token,
    ...text,
    data,
    priority: "high",
    channelId: channel(p),
    sound: p.sound ? "default" : null,
    ...(p.badge && !data.test ? { badge: 1 } : {}),
    ttl: 300,
  };
}
