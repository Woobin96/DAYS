import { useDaysToast } from "@/components/DaysToast";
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

import { useCollection } from "./useCollection";
import { secret } from "@/services/friends/registry";
import { readCollection } from "@/services/friends/remote";
import { available } from "@/services/friends/collection";
import type { FriendId } from "@/services/friends/registry";
function useStore() {
  const toast = useDaysToast();
  const { userId, preview } = useCalendar();
  const settings = usePreferences(userId, preview);
  const { active } = settings;
  const collection = useCollection(userId, preview, settings.offline, active);
  const canUse = (id: FriendId) =>
    preview ? !secret(id) : available(collection.data, id);
  const first = collection.data?.basic.length === 0 && !collection.data.admin;
  async function start(id: FriendId, keep: boolean) {
    try {
      await readCollection(userId, id, keep);
      toast.success("FRIENDS 캐릭터가 변경되었습니다.");
      return true;
    } catch {
      toast.error("FRIENDS 캐릭터를 변경하지 못했습니다.");
      return false;
    } finally {
      collection.refresh();
      settings.retry();
    }
  }
  const unverified =
    !!settings.value.character_id && !canUse(settings.value.character_id);
  const value = unverified
    ? { ...settings.value, character_id: null, character_custom_name: null }
    : settings.value;
  const save: typeof settings.save = async (edit, resolution) => {
    if (edit.character_id && !canUse(edit.character_id)) return false;
    if (
      unverified &&
      resolution !== "server" &&
      !edit.character_id &&
      !edit.character_onboarding_completed
    )
      return false;
    return settings.save(edit, resolution);
  };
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
    if (
      settings.ready &&
      !preview &&
      settings.entry !== "loading" &&
      settings.entry !== "retry" &&
      (!unverified ||
        collection.fresh ||
        !settings.value.character_widget_enabled ||
        !settings.value.character_enabled)
    )
      widgets?.friend?.(userId, widgetId ?? "", mode);
  }, [
    settings.ready,
    settings.entry,
    collection.fresh,
    settings.value.character_widget_enabled,
    settings.value.character_enabled,
    unverified,
    preview,
    userId,
    widgetId,
    mode,
  ]);
  return {
    ...settings,
    value,
    save,
    canUse,
    first,
    start,
    collection,
    unverified,
    id,
    react,
    reaction,
  };
}
const Context = createContext<ReturnType<typeof useStore> | null>(null);
export function useFriends() {
  const value = useContext(Context);
  if (!value) throw Error("FriendsProvider missing");
  return value;
}
export function FriendsProvider({ children }: PropsWithChildren) {
  const { userId } = useCalendar();
  return <Owner key={userId}>{children}</Owner>;
}
function Owner({ children }: PropsWithChildren) {
  const store = useStore();
  return <Context.Provider value={store}>{children}</Context.Provider>;
}
