import { useEffect, useState } from "react";
import { shiftDay } from "@/utils/dates";
import type { Occurrence } from "@/services/calendar/types";
import { useCalendar } from "./Store";

export function usePage(from: string, end: string, agenda: boolean) {
  const { range, categories } = useCalendar();
  const [limit, extend] = useState({ from, pages: 1 });
  const pages = agenda && limit.from === from ? limit.pages : 1;
  const [rows, setRows] = useState<Occurrence[]>([]);
  const [error, fail] = useState(false);
  const [loading, wait] = useState(true);
  const [attempt, retry] = useState(0);
  const to = agenda ? shiftDay(from, pages * 31) : end;
  useEffect(() => {
    if (!categories.length) return;
    let active = true;
    wait(true);
    fail(false);
    const requests = Array.from({ length: pages }, (_, i) =>
      agenda
        ? range(shiftDay(from, i * 31), shiftDay(from, (i + 1) * 31))
        : range(from, to),
    );
    Promise.all(requests)
      .then((results) => {
        if (!active) return;
        const unique = new Map<string, Occurrence>();
        for (const batch of results) for (const e of batch) unique.set(e.id, e);
        setRows([...unique.values()]);
      })
      .catch(() => {
        if (active) fail(true);
      })
      .finally(() => {
        if (active) wait(false);
      });
    return () => {
      active = false;
    };
  }, [from, to, pages, range, categories, attempt, agenda]);
  return {
    items: rows,
    error,
    loading,
    retry: () => retry((n) => n + 1),
    to,
    more: () => extend({ from, pages: pages + 1 }),
  };
}
