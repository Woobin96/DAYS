import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { useLocalSearchParams, useRouter, Redirect } from "expo-router";
import { AppButton, AppText, LoadingIndicator } from "@/components";
import { callbackCode, message, network } from "@/services/auth/policy";
import {
  exchange,
  startRecovery,
  resetPassword,
} from "@/services/auth/actions";
import { forgetRecovery } from "@/services/auth/client";
import { AuthScreen, Form } from "./Form";
import { useSession } from "./Session";
export default function Callback({ recovery = false }: { recovery?: boolean }) {
  const params = useLocalSearchParams();
  const { state, logout, preview } = useSession();
  const [error, fail] = useState("");
  const [user, setUser] = useState("");
  const [complete, done] = useState("");
  const router = useRouter();
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      if (live) fail(network);
    }, 30000);
    async function handle() {
      try {
        if (Platform.OS === "web")
          window.history.replaceState(
            window.history.state,
            "",
            window.location.pathname,
          );
        const code = callbackCode(params);
        if (recovery) {
          const id = await startRecovery(code);
          if (live) {
            clearTimeout(timer);
            setUser(id);
          }
        } else {
          await exchange(code);
          if (live) done("ok");
        }
      } catch (e) {
        clearTimeout(timer);
        if (live) fail(message(e, true));
      }
    }
    void handle();
    return () => {
      live = false;
      clearTimeout(timer);
      if (recovery) forgetRecovery();
    };
  }, [params.code, params.error, recovery]);
  if (error)
    return (
      <AuthScreen title="인증을 완료하지 못했어요" back={false}>
        <AppText accessibilityRole="alert">{error}</AppText>
        <AppButton
          label="돌아가기"
          onPress={() =>
            router.replace(
              state.account || preview
                ? "/"
                : recovery
                  ? "/forgot-password"
                  : "/login",
            )
          }
        />
      </AuthScreen>
    );
  if (!recovery && complete && state.account) return <Redirect href="/" />;
  if (recovery && complete)
    return (
      <AuthScreen title="비밀번호를 변경했어요" back={false}>
        <AppText>{complete}</AppText>
        <AppButton
          label="로그인 화면으로"
          onPress={() => router.replace("/login")}
        />
      </AuthScreen>
    );
  if (recovery && user)
    return (
      <AuthScreen title="새 비밀번호 설정">
        <Form
          kind="reset"
          label="비밀번호 변경"
          submit={async (fields) => {
            const revoked = await resetPassword(fields.password, user);
            if (state.account || preview) await logout();
            done(
              revoked
                ? "새 비밀번호로 로그인해 주세요."
                : "다른 기기의 로그아웃을 확인할 수 없습니다. 새 비밀번호로 로그인해 주세요.",
            );
          }}
        />
      </AuthScreen>
    );
  return (
    <AuthScreen title="인증 확인 중" back={false}>
      <LoadingIndicator />
    </AuthScreen>
  );
}
