import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { useCalendar } from "../calendar/Store";
import { usePreferences } from "./usePreferences";
import type { Reaction } from "@/services/friends/state";
import { widgets } from "../widgets/bridge";
import { useTheme } from "@/theme";

function useStore() {
  const { userId, preview } = useCalendar();
  const settings = usePreferences(userId, preview);
  const { value, active } = settings;
  const id = value.character_enabled ? value.character_id : null;
  const [reaction, show] = useState<{ pose: Reaction; taskDate?: string }>();
  const last = useRef(new Set<string>()).current;
  const react = useCallback(
    (pose?: Reaction, event?: string, taskDate?: string) => {
      if (event && last.has(event)) return;
      if (event) {
        last.add(event);
        if (last.size > 32) last.delete(last.values().next().value!);
      }
      show((old) =>
        old?.pose === "ERROR" && pose && pose !== "ERROR"
          ? old
          : pose
            ? { pose, taskDate }
            : undefined,
      );
    },
    [last],
  );
  useEffect(() => {
    if (!reaction) return;
    if (!active) {
      show(undefined);
      return;
    }
    const timer = setTimeout(() => show(undefined), 2400);
    return () => clearTimeout(timer);
  }, [reaction, active]);
  const widgetId = value.character_widget_enabled ? id : null;
  const { mode } = useTheme();
  useEffect(() => {
    if (settings.ready && !preview)
      widgets?.friend?.(userId, widgetId ?? "", mode);
  }, [settings.ready, preview, userId, widgetId, mode]);
  return { ...settings, id, react, reaction };
}
const Context = createContext<ReturnType<typeof useStore> | null>(null);
export function useFriends() {
  const value = useContext(Context);
  if (!value) throw Error("FriendsProvider missing");
  return value;
}
export function FriendsProvider({ children }: PropsWithChildren) {
  const store = useStore();
  return <Context.Provider value={store}>{children}</Context.Provider>;
}
