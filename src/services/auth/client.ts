import "./crypto";
import { createClient } from "@supabase/supabase-js";
import { Platform } from "react-native";
import { storage, recoveryStorage } from "@/storage/session";
import brand from "@/constants/brand.json";
const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const web = Platform.OS === "web";
const hasPublicConfig = !!(
  url &&
  /^https:\/\/[\w.-]+(:\d+)?\/?$/.test(url) &&
  key?.startsWith("sb_publishable_")
);
export const insecureContext =
  web && typeof window !== "undefined" && !window.isSecureContext;
export const configured =
  hasPublicConfig &&
  (!web || (typeof window !== "undefined" && !insecureContext));
export function redirect(recovery = false) {
  const path = recovery ? "auth/recovery" : "auth/callback";
  return web
    ? window.location.origin + "/" + path
    : brand.scheme + "://" + path;
}
const temporary = recoveryStorage();
async function timedFetch(input: RequestInfo | URL, init?: RequestInit) {
  const controller = new AbortController();
  const path =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : input.url;
  const timeout = setTimeout(
    () => controller.abort(),
    path.endsWith("/functions/v1/google-calendar")
      ? 95000
      : path.endsWith("/functions/v1/delete-account")
        ? 60000
        : 12000,
  );
  const abort = () => controller.abort();
  init?.signal?.addEventListener("abort", abort);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch {
    return new Response("{}", { status: 503 });
  } finally {
    clearTimeout(timeout);
    init?.signal?.removeEventListener("abort", abort);
  }
}
function client(recovery: boolean) {
  if (insecureContext) throw { code: "insecure_web" };
  if (!configured || !url || !key) throw { code: "config" };
  return createClient(url, key, {
    global: { fetch: timedFetch },
    auth: {
      storageKey:
        "days." + new URL(url).hostname + (recovery ? ".reset" : ".auth"),
      storage: recovery ? temporary : storage,
      persistSession: true,
      autoRefreshToken: !recovery,
      detectSessionInUrl: false,
      flowType: "pkce",
    },
  });
}
let main: ReturnType<typeof client> | undefined;
let reset: ReturnType<typeof client> | undefined;
export function supabase() {
  return (main ??= client(false));
}
export function recoveryClient() {
  return (reset ??= client(true));
}
export function forgetRecovery() {
  temporary.clear();
}
export async function forgetSession() {
  const prefix = "days." + new URL(url!).hostname;
  try {
    await supabase().auth.signOut({ scope: "local" });
  } finally {
    forgetRecovery();
    await Promise.all(
      [
        ".auth",
        ".auth-code-verifier",
        ".auth-user",
        ".reset-code-verifier",
      ].map((k) => storage.removeItem(prefix + k)),
    );
  }
}
