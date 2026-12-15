import type { CalendarEvent, Task } from "@/types/domain";
import { shiftDay } from "@/utils/dates";
import { dashboardReader } from "@/services/dashboard";

// Seoul-only examples are constructed in memory for the explicit developer preview.
export function previewReader(today: string, zone: string) {
  const entity = { revision: 1, userId: "preview" };
  const day = (offset: number) => shiftDay(today, offset);
  const time = (offset: number, hour: string) =>
    day(offset) + "T" + hour + ":00+09:00";
  const event = { ...entity, zone, sourceId: "local", allDay: false };
  const events: CalendarEvent[] = [
    {
      ...event,
      id: "a",
      title: "도서 반납일",
      allDay: true,
      startsAt: today,
      endsAt: day(1),
      color: "warning",
    },
    {
      ...event,
      id: "b",
      title: "프로젝트 주간 회의",
      location: "회의실 A",
      startsAt: time(0, "10:00"),
      endsAt: time(0, "11:00"),
      color: "blue",
    },
    {
      ...event,
      id: "c",
      title: "필라테스",
      location: "스튜디오",
      startsAt: time(0, "19:00"),
      endsAt: time(0, "20:00"),
      color: "success",
    },
    {
      ...event,
      id: "d",
      title: "친구와 점심",
      startsAt: time(1, "12:30"),
      endsAt: time(1, "13:30"),
      color: "primary",
    },
    {
      ...event,
      id: "e",
      title: "제주 여행",
      allDay: true,
      startsAt: day(3),
      endsAt: day(5),
      color: "blue",
    },
    {
      ...event,
      id: "f",
      title: "독서 모임",
      startsAt: time(6, "17:00"),
      endsAt: time(6, "18:00"),
      color: "success",
    },
  ];
  const tasks: Task[] = [
    {
      ...entity,
      id: "a",
      title: "아침 스트레칭",
      localDate: today,
      completed: true,
    },
    {
      ...entity,
      id: "b",
      title: "여행 짐 챙기기",
      dueAt: time(0, "21:00"),
      completed: false,
      priority: "high",
    },
    {
      ...entity,
      id: "c",
      title: "책 20쪽 읽기",
      localDate: today,
      completed: false,
    },
    {
      ...entity,
      id: "d",
      title: "점심 예약 확인",
      localDate: day(1),
      completed: false,
    },
  ];
  return dashboardReader(entity.userId, zone, {
    events,
    tasks,
    sources: [{ ...entity, id: "local", kind: "personal", zone }],
    ddays: [
      {
        ...entity,
        id: "trip",
        pinned: true,
        category: "여행",
        title: "제주 여행",
        localDate: day(3),
        displayValue: "D-3",
        count: "down",
        color: "primary",
      },
    ],
  });
}
