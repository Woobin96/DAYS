import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState, Platform, View, Image } from "react-native";
import { AppButton, AppScreen, AppText, LoadingIndicator } from "@/components";
import { configured, supabase } from "@/services/auth/client";
import { currentAccount, type Account } from "@/services/auth/actions";
import { expired, message, network } from "@/services/auth/policy";
import brand from "@/constants/brand.json";
import { useTheme } from "@/theme";
type State =
  | {
      status: "INITIALIZING" | "UNAUTHENTICATED" | "ERROR" | "REFRESHING";
      account?: undefined;
      notice?: string;
    }
  | { status: "AUTHENTICATED"; account: Account; notice?: undefined };
type SessionValue = {
  drafts: Map<string, unknown>;
  state: State;
  preview: boolean;
  enterPreview: () => void;
  logout: () => Promise<void>;
  verifyEmail: string;
  setVerifyEmail: (email: string) => void;
};
const Session = createContext<SessionValue | null>(null);
export function useSession() {
  const session = useContext(Session);
  if (!session) throw Error("SessionProvider missing");
  return session;
}
function Brand() {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: "center", gap: 4 }}>
      <Image
        source={require("../../../assets/icon.png")}
        style={{ width: 64, height: 64, borderRadius: 16 }}
      />
      <AppText variant="display" style={{ letterSpacing: -1 }}>
        {brand.name}
        <AppText variant="display" style={{ color: colors.primary }}>
          .
        </AppText>
      </AppText>
      <AppText style={{ color: colors.muted }}>{brand.slogan}</AppText>
    </View>
  );
}
export function SessionProvider({ children }: PropsWithChildren) {
  const [state, set] = useState<State>({ status: "INITIALIZING" });
  const [preview, showPreview] = useState(false);
  const [verifyEmail, setVerifyEmail] = useState("");
  const generation = useRef(0);
  const drafts = useRef(new Map<string, unknown>());
  const activeId = useRef<string | null>(null);
  const signingOut = useRef(false);
  const clear = useCallback((notice?: string) => {
    generation.current++;
    drafts.current = new Map();
    activeId.current = null;
    setVerifyEmail("");
    showPreview(false);
    set({ status: "UNAUTHENTICATED", notice });
  }, []);
  const refresh = useCallback(async () => {
    if (signingOut.current) return;
    if (!configured) {
      clear();
      return;
    }
    const ticket = ++generation.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const account = await Promise.race([
        currentAccount(() => ticket === generation.current),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject({ status: 0 }), 25000);
        }),
      ]);
      if (ticket !== generation.current) return;
      if (!account) {
        clear(activeId.current ? expired : undefined);
        return;
      }
      if (activeId.current !== account.id) drafts.current = new Map();
      activeId.current = account.id;
      setVerifyEmail("");
      showPreview(false);
      set({ status: "AUTHENTICATED", account });
    } catch (e) {
      if (ticket !== generation.current) return;
      const notice = message(e);
      if (
        notice === expired ||
        (e as { code?: string })?.code === "email_not_confirmed"
      )
        clear(notice);
      else set({ status: "ERROR", notice });
    } finally {
      clearTimeout(timer);
    }
  }, [clear]);
  async function logout() {
    if (signingOut.current) return;
    generation.current++;
    signingOut.current = true;
    try {
      if (!preview && configured) {
        const { error } = await supabase().auth.signOut({ scope: "local" });
        if (error) {
          const { data } = await supabase().auth.getSession();
          if (data.session) throw error;
          clear(
            "이 기기에서 로그아웃했습니다. 서버 세션 종료는 확인하지 못했습니다.",
          );
          return;
        }
      }
      clear();
    } finally {
      signingOut.current = false;
    }
  }
  useEffect(() => {
    if (!configured) {
      clear();
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 0);
    };
    const client = supabase().auth;
    let restoring = true;
    const { data } = client.onAuthStateChange((event, session) => {
      if (signingOut.current) return;
      if (event === "SIGNED_OUT") {
        clearTimeout(timer);
        clear(expired);
        return;
      }
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        // getSession awaits the SDK's initial restore, including any refresh.
        if (restoring) return;
        generation.current++;
        if (activeId.current && activeId.current !== session?.user.id) {
          set({ status: "REFRESHING" });
        }
        check();
      }
    });
    void refresh().finally(() => {
      restoring = false;
    });
    const app = AppState.addEventListener("change", (next) => {
      if (next === "active") {
        if (Platform.OS !== "web") void client.startAutoRefresh();
        if (activeId.current) {
          set({ status: "REFRESHING" });
          check();
        }
      } else if (Platform.OS !== "web") void client.stopAutoRefresh();
    });
    return () => {
      generation.current++;
      data.subscription.unsubscribe();
      app.remove();
      clearTimeout(timer);
    };
  }, [clear, refresh]);
  if (
    state.status === "INITIALIZING" ||
    state.status === "ERROR" ||
    state.status === "REFRESHING"
  ) {
    return (
      <AppScreen full>
        <View style={{ flex: 1, justifyContent: "center", gap: 24 }}>
          <Brand />
          {state.status === "ERROR" ? (
            <>
              <AppText
                accessibilityRole="alert"
                style={{ textAlign: "center" }}
              >
                {state.notice ?? network}
              </AppText>
              <AppButton
                label="다시 시도"
                onPress={() => {
                  set({ status: "REFRESHING" });
                  void refresh();
                }}
              />
              <AppButton
                label="로그아웃"
                onPress={() =>
                  void logout().catch(() =>
                    set({ status: "ERROR", notice: network }),
                  )
                }
              />
            </>
          ) : (
            <LoadingIndicator />
          )}
        </View>
      </AppScreen>
    );
  }
  return (
    <Session.Provider
      value={{
        state,
        preview,
        drafts: drafts.current,
        enterPreview: () => {
          if (__DEV__ && !configured && !state.account) {
            setVerifyEmail("");
            showPreview(true);
          }
        },
        logout,
        verifyEmail,
        setVerifyEmail,
      }}
    >
      {children}
    </Session.Provider>
  );
}
