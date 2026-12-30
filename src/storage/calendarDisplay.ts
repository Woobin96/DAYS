import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useRef, useState } from "react";
import { modes, type Mode } from "../services/calendar/dates";

export const density = { normal: "기본", wide: "넓게", dense: "촘촘하게" };
export type Display = {
  start: 0 | 1;
  adjacent: boolean;
  contrast: boolean;
  spacing: keyof typeof density;
  initial: Mode | "last";
};
const defaults: Display = {
  start: 0, adjacent: true, contrast: false, spacing: "normal", initial: "last",
};
const sources = ["전체", "DAYS", "커플", "Google Calendar", "D-Day", "Task"];

export function useDisplay(user: string, widget: boolean) {
  const [display, setDisplay] = useState(defaults);
  const [mode, setMode] = useState<Mode>("month");
  const [source, select] = useState("전체");
  const [warning, warn] = useState("");
  const changed = useRef(new Set<string>());
  const writes = useRef(Promise.resolve());
  const modeKey = "days.calendar.mode." + user;
  const sourceKey = "days.sources." + user;
  const key = "days.calendar.display." + user;
  useEffect(() => {
    let active = true;
    Promise.all([key, modeKey, sourceKey].map(k => AsyncStorage.getItem(k)))
      .then(([raw, last, saved]) => {
        if (!active) return;
        if (saved && sources.includes(saved) && !changed.current.has(sourceKey))
          select(saved);
        if (last && Object.hasOwn(modes, last) && !changed.current.has(modeKey))
          setMode(last as Mode);
        if (!raw || changed.current.has(key)) return;
        const value = JSON.parse(raw);
        if (!value || typeof value !== "object") return;
        const initial = typeof value.initial === "string" && Object.hasOwn(modes, value.initial)
          ? value.initial : "last";
        setDisplay({
          start: value.start === 1 ? 1 : 0,
          adjacent: value.adjacent !== false,
          contrast: value.contrast === true,
          spacing: typeof value.spacing === "string" && Object.hasOwn(density, value.spacing)
            ? value.spacing : "normal",
          initial,
        });
        if (initial !== "last" && !changed.current.has(modeKey)) setMode(initial);
      })
      .catch(() => { if (active) warn("표시 설정을 읽지 못했습니다."); });
    return () => { active = false; };
  }, [key, modeKey, sourceKey]);
  useEffect(() => {
    if (widget) {
      changed.current.add(sourceKey);
      select("전체");
    }
  }, [widget, sourceKey]);
  function save(k: string, value: string) {
    changed.current.add(k);
    writes.current = writes.current.then(() => AsyncStorage.setItem(k, value))
      .catch(() => warn("표시 설정 저장 실패 · 설정을 다시 선택해 주세요."));
  }
  return {
    mode, source, display, warning,
    chooseMode(m: Mode) { setMode(m); save(modeKey, m); },
    selectSource(s: string) { select(s); save(sourceKey, s); },
    configure(patch: Partial<Display>) {
      const next = { ...display, ...patch };
      setDisplay(next);
      save(key, JSON.stringify(next));
    },
  };
}
