import { Platform } from "react-native";
import { openAuthSessionAsync } from "expo-web-browser";
import { recoveryClient, redirect, supabase, forgetRecovery } from "./client";
import { singleExchange, type Fields } from "./policy";
export type Account = {
  id: string;
  email: string;
  nickname: string;
  provider: string;
  avatar_url: string | null;
};
export async function currentAccount(
  isCurrent: () => boolean,
): Promise<Account | null> {
  const db = supabase();
  const { data, error } = await db.auth.getSession();
  if (error) throw error;
  if (!data.session || !isCurrent()) return null;
  const result = await db.auth.getUser(data.session.access_token);
  if (!isCurrent()) return null;
  if (result.error) {
    if (
      [401, 403].includes(result.error.status ?? 0) ||
      ["session_not_found", "user_not_found", "bad_jwt"].includes(
        result.error.code ?? "",
      )
    ) {
      await db.auth.signOut({ scope: "local" });
      throw { code: "expired" };
    }
    throw result.error;
  }
  const user = result.data.user;
  if (!user.email_confirmed_at) {
    await db.auth.signOut({ scope: "local" });
    throw { code: "email_not_confirmed" };
  }
  const profile = await db
    .from("profiles")
    .select("id,nickname,avatar_url")
    .eq("id", user.id)
    .maybeSingle();
  if (!isCurrent()) return null;
  if (profile.error)
    throw profile.status >= 500
      ? { status: profile.status }
      : { code: "profile" };
  if (!profile.data || profile.data.id !== user.id) {
    await db.auth.signOut({ scope: "local" });
    throw { code: "expired" };
  }
  return {
    ...profile.data,
    email: user.email ?? "",
    provider: user.app_metadata.provider === "google" ? "Google" : "이메일",
  };
}
export async function login({ email, password }: Fields) {
  const { error } = await supabase().auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
}
export async function signup({ email, password, nickname }: Fields) {
  const { data, error } = await supabase().auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: { nickname: nickname.trim() },
      emailRedirectTo: redirect(),
    },
  });
  if (
    error &&
    error.code !== "user_already_exists" &&
    error.code !== "email_exists"
  )
    throw error;
  return !!data.session;
}
export async function resend(email: string) {
  const { error } = await supabase().auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: redirect() },
  });
  if (
    error &&
    !["email_not_found", "user_not_found", "email_exists"].includes(
      error.code ?? "",
    )
  )
    throw error;
}
export async function forgot(email: string) {
  const { error } = await recoveryClient().auth.resetPasswordForEmail(
    email.trim(),
    { redirectTo: redirect(true) },
  );
  if (error && error.code !== "user_not_found") throw error;
}
export const exchange = singleExchange(async (code) => {
  const { data, error } = await supabase().auth.exchangeCodeForSession(code);
  if (error || !data.session) throw error ?? { code: "link" };
});
export const startRecovery = singleExchange(async (code) => {
  const auth = recoveryClient().auth;
  const { data, error } = await auth.exchangeCodeForSession(code);
  if (
    error ||
    !data.session ||
    !("redirectType" in data) ||
    data.redirectType !== "recovery"
  ) {
    forgetRecovery();
    throw error ?? { code: "link" };
  }
  const result = await auth.getUser();
  if (result.error) {
    forgetRecovery();
    throw result.error;
  }
  return result.data.user.id;
});
export async function resetPassword(password: string, userId: string) {
  const auth = recoveryClient().auth;
  const { data, error } = await auth.getUser();
  if (error || data.user.id !== userId) throw error ?? { code: "expired" };
  const updated = await auth.updateUser({ password });
  if (updated.error) throw updated.error;
  const signedOut = await auth.signOut({ scope: "global" });
  forgetRecovery();
  return !signedOut.error;
}
export async function google() {
  const redirectTo = redirect();
  const { data, error } = await supabase().auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      queryParams: { prompt: "select_account" },
    },
  });
  if (error) throw error;
  if (Platform.OS === "web") {
    window.location.assign(data.url);
    return;
  }
  const result = await openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== "success") throw { code: "cancelled" };
  if (result.url.split("?")[0] !== redirectTo) throw { code: "link" };
  const params = new URL(result.url).searchParams;
  if (params.getAll("code").length > 1) throw { code: "link" };
  return { code: params.get("code") ?? "", error: params.get("error") ?? "" };
}
