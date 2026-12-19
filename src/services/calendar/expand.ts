import { eventDays } from "../dashboard.ts";
import type { EventCategory } from "../../types/domain";
import type { Occurrence, Series } from "./types";
export function expand(
  items: Series[],
  categories: EventCategory[],
  from: string,
  to: string,
  zone: string,
): Occurrence[] {
  return items.flatMap((master) => {
    const span = eventDays(master, zone);
    if (!span || span.first >= to || span.last < from) return [];
    const category = categories.find((c) => c.id === master.categoryId);
    return [
      {
        ...master,
        master,
        originalDay: span.first,
        override: false,
        sourceName: "DAYS",
        categoryName: category?.name ?? "미분류",
        color: master.color ?? category?.color ?? "muted",
      },
    ];
  });
}
