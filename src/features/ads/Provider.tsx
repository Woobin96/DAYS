import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState } from "react-native";
import { useIsFocused } from "expo-router";
import type { AdsConsentInfo } from "react-native-google-mobile-ads";
import { useModalVisible } from "@/components/Motion";
import { useSession } from "../auth/Session";
import { initializer, updateConsent } from "./Consent";
import { settings } from "./config";
import {
  consentAllows,
  demoUnit,
  eligible,
  errorCode,
  sessionAllows,
  slotDelay,
  type Entitlement,
  type Init,
  type Placement,
} from "./policy";
import { loadSDK, supported, type AdsSDK } from "./sdk";

export const IntroFinished = createContext(false);
const initialize = initializer(loadSDK);
const Ads = createContext<ReturnType<typeof useManager> | null>(null);
export const useAds = () => useContext(Ads)!;

function useManager(entitlement: Entitlement) {
  const { state, preview } = useSession();
  const intro = useContext(IntroFinished);
  const modal = useModalVisible();
  const [active, setActive] = useState(AppState.currentState === "active");
  const [mock, simulate] = useState(false);
  const [status, setStatus] = useState<Init>("idle");
  const [sdk, setSdk] = useState<AdsSDK>();
  const [info, setInfo] = useState<AdsConsentInfo>();
  const [consent, setConsent] = useState<
    "idle" | "checking" | "done" | "failed"
  >("idle");
  const [last, setLast] = useState<string>();
  const [code, setCode] = useState<string>();
  const pending = useRef(false);
  const mounted = useRef(false);
  const cooldown = useRef(new Map<Placement, number>());
  const rights = mock ? "removed" : entitlement;
  const session = sessionAllows(
    state.status === "AUTHENTICATED",
    preview,
    intro,
  );
  const enabled =
    settings.enabled && settings.configured.app && supported && session;
  const available = enabled && active && !modal && rights === "free";
  const current = useRef(available);
  useLayoutEffect(() => {
    current.current = available;
  }, [available]);
  useLayoutEffect(() => {
    mounted.current = true;
    const listener = AppState.addEventListener("change", (s) =>
      setActive(s === "active"),
    );
    return () => {
      mounted.current = false;
      listener.remove();
    };
  }, []);

  const report = useCallback((placement: Placement, failure?: string) => {
    if (!mounted.current) return;
    setLast(placement.toUpperCase() + (failure ? " · 실패" : " · 로드 완료"));
    if (failure) setCode(failure);
  }, []);

  const refresh = useCallback(
    async (change = false, stillHere: () => boolean = () => true) => {
      if (!current.current || pending.current) return;
      pending.current = true;
      setConsent("checking");
      const live = () =>
        mounted.current &&
        current.current &&
        stillHere() &&
        AppState.currentState === "active";
      try {
        const next = await updateConsent(loadSDK().AdsConsent, change, live);
        if (!mounted.current) return;
        if (next) setInfo(next);
        setConsent(next ? "done" : "idle");
      } catch (e) {
        if (mounted.current) {
          setCode(errorCode(e));
          setConsent("failed");
        }
      } finally {
        pending.current = false;
      }
    },
    [],
  );

  const allowed = consent === "done" && consentAllows(info);
  useEffect(() => {
    if (!available || !allowed || status !== "idle") return;
    setStatus("initializing");
    void initialize().then(
      (value) => {
        if (!mounted.current) return;
        setSdk(value);
        setStatus("ready");
      },
      (e) => {
        if (!mounted.current) return;
        setStatus("failed");
        setCode(errorCode(e));
      },
    );
  }, [available, allowed, status]);

  const inspect = async () => {
    if (!sdk || !enabled || rights !== "free") return;
    try {
      await sdk.default().openAdInspector();
    } catch (e) {
      setCode(errorCode(e));
    }
  };
  return {
    enabled,
    available,
    rights,
    mock,
    simulate,
    status,
    consent,
    info,
    refresh,
    canRequest:
      enabled &&
      rights === "free" &&
      allowed &&
      status === "ready" &&
      (settings.configured.home ||
        settings.configured.dday ||
        settings.configured.my),
    sdk,
    last,
    code,
    inspect,
    report,
    cooldown,
  };
}

// The parent tab tree is keyed by account. No user identifier crosses the SDK boundary.
export function AdProvider({
  children,
  entitlement = "free",
}: PropsWithChildren<{ entitlement?: Entitlement }>) {
  const manager = useManager(entitlement);
  return <Ads.Provider value={manager}>{children}</Ads.Provider>;
}

export function useSlot(placement: Placement, visible = true) {
  const {
    available,
    rights,
    consent,
    refresh,
    sdk,
    canRequest,
    report,
    cooldown,
  } = useAds();
  const focused = useIsFocused();
  const active =
    visible &&
    focused &&
    available &&
    eligible(settings, supported, rights, placement);
  const here = useRef(false);
  useLayoutEffect(() => {
    here.current = active;
    return () => {
      here.current = false;
    };
  }, [active]);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!active) {
      setSettled(false);
      return;
    }
    // Ignore transient visits during navigation. Never poll after a failed load.
    const timer = setTimeout(
      () => {
        if (AppState.currentState === "active" && here.current)
          setSettled(true);
      },
      slotDelay(Date.now(), cooldown.current.get(placement) ?? 0),
    );
    return () => clearTimeout(timer);
  }, [active, placement, cooldown]);
  useEffect(() => {
    if (active && settled && consent === "idle")
      void refresh(false, () => here.current);
  }, [active, settled, consent, refresh]);
  const ready = active && settled && canRequest && sdk;
  useEffect(() => {
    if (ready) cooldown.current.set(placement, Date.now() + 30000);
  }, [ready, placement, cooldown]);
  const record = useCallback(
    (failure?: string) => report(placement, failure),
    [placement, report],
  );
  return ready
    ? { sdk, unitId: demoUnit(placement, sdk.TestIds), record }
    : null;
}

export type Slot = NonNullable<ReturnType<typeof useSlot>>;
