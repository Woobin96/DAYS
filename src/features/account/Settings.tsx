import { useDaysToast } from "@/components/DaysToast";
import {
  createContext,
  useContext,
  useRef,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import { Platform } from "react-native";
import * as Haptics from "expo-haptics";
import { usePathname, useRouter } from "expo-router";
import { defaults, type Settings } from "@/services/account/settings";
import { preferences, savePreferences } from "@/storage/account";
import { useSession } from "../auth/Session";
import { useCalendar } from "../calendar/Store";
import { LoadingIndicator } from "@/components";

const SettingsContext = createContext({
  value: defaults,
  change: (_v: Partial<Settings>) => {},
  failed: false,
  pulse: () => {},
});
export const useSettings = () => useContext(SettingsContext);
export function SettingsProvider({ children }: PropsWithChildren) {
  const { userId } = useCalendar(),
    { drafts } = useSession();
  const router = useRouter(),
    path = usePathname();
  const [value, set] = useState<Settings>(),
    [failed, fail] = useState(false);
  const toast = useDaysToast();
  const saved = useRef(defaults);
  const revision = useRef(0);
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    let live = true;
    preferences(userId)
      .catch(() => {
        if (live) fail(true);
        return defaults;
      })
      .then((v) => {
        if (live) {
          saved.current = v;
          set(v);
        }
      });
    return () => {
      live = false;
    };
  }, [userId]);
  useEffect(() => {
    if (!value || drafts.has("startup")) return;
    drafts.set("startup", true);
    if (path === "/" && value.start !== "today")
      router.replace(
        ("/" + value.start) as "/my" | "/calendar" | "/dday" | "/task",
      );
  }, [value, path, drafts, router]);
  if (!value) return <LoadingIndicator />;
  function pulse(enabled = value?.haptic) {
    if (enabled && Platform.OS !== "web")
      void Haptics.selectionAsync().catch(() => {});
  }
  function change(patch: Partial<Settings>) {
    const next = { ...value!, ...patch };
    if (
      Object.entries(patch).every(([k, v]) => value![k as keyof Settings] === v)
    )
      return;
    const request = ++revision.current;
    set(next);
    pulse(next.haptic);
    queue.current = queue.current
      .then(() => savePreferences(userId, next))
      .then(
        () => {
          saved.current = next;
          if (request === revision.current) {
            fail(false);
            toast.success("설정이 변경되었습니다.");
          }
        },
        () => {
          if (request === revision.current) {
            set(saved.current);
            fail(true);
            toast.error("설정을 저장하지 못했습니다.");
          }
        },
      );
  }
  return (
    <SettingsContext.Provider
      value={{ value, change, failed, pulse: () => pulse() }}
    >
      {children}
    </SettingsContext.Provider>
  );
}
