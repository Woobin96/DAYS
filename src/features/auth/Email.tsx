import { useEffect, useState } from "react";
import { Redirect, useRouter } from "expo-router";
import { AppButton, AppText, ErrorState } from "@/components";
import { signup, resend, forgot } from "@/services/auth/actions";
import { AuthScreen, Form, TextAction, useRequest } from "./Form";
import { useSession } from "./Session";
export function Signup() {
  const { setVerifyEmail } = useSession();
  const router = useRouter();
  return (
    <AuthScreen
      title="회원가입"
      subtitle="DAYS에서 사용할 닉네임과 이메일을 입력해 주세요."
    >
      <Form
        kind="signup"
        label="회원가입"
        submit={async (fields) => {
          if (!(await signup(fields))) {
            setVerifyEmail(fields.email.trim());
            router.replace("/verify-email");
          }
        }}
      />
    </AuthScreen>
  );
}
export function Verify() {
  const { verifyEmail } = useSession();
  const router = useRouter();
  const [until, delay] = useState(() => Date.now() + 60000);
  const [now, tick] = useState(Date.now);
  const { busy, error, run } = useRequest();
  const seconds = Math.max(0, Math.ceil((until - now) / 1000));
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (!verifyEmail) return <Redirect href="/signup" />;
  return (
    <AuthScreen
      title="이메일을 확인해 주세요"
      subtitle="인증이 필요한 경우 아래 주소로 메일을 보냈습니다. 가입을 시작한 기기와 브라우저에서 최신 링크를 열어 주세요."
    >
      <AppText variant="large">{verifyEmail}</AppText>
      {!!error && <ErrorState message={error} />}
      <AppButton
        label={seconds ? "재발송까지 " + seconds + "초" : "인증 메일 재발송"}
        onPress={
          seconds || busy
            ? undefined
            : () =>
                void run(async () => {
                  delay(Date.now() + 60000);
                  await resend(verifyEmail);
                })
        }
      />
      <TextAction
        label="이메일 주소 변경"
        onPress={() => router.replace("/signup")}
      />
      <TextAction
        label="로그인 화면으로"
        onPress={() => router.replace("/login")}
      />
    </AuthScreen>
  );
}
export function Forgot() {
  const [sent, done] = useState(false);
  return (
    <AuthScreen
      title="비밀번호 찾기"
      subtitle={
        sent
          ? "가입된 주소라면 재설정 메일이 발송됩니다. 요청한 기기와 브라우저에서 링크를 열어 주세요."
          : "가입할 때 사용한 이메일을 입력해 주세요."
      }
    >
      {sent ? (
        <TextAction label="다른 이메일 입력" onPress={() => done(false)} />
      ) : (
        <Form
          kind="forgot"
          label="재설정 메일 받기"
          submit={async (values) => {
            await forgot(values.email);
            done(true);
          }}
        />
      )}
    </AuthScreen>
  );
}
