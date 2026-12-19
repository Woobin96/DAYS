import { useState, useEffect } from "react";
import { View } from "react-native";
import { AppButton, AppText, AppTextInput } from "@/components";
import { useTheme } from "@/theme";
import { useSession } from "../auth/Session";
import { TextAction, useRequest } from "../auth/Form";
import { removal } from "@/services/account/repository";
import { Hint } from "./Parts";

export function Removal({
  close,
  lock,
}: {
  close: () => void;
  lock: (v: boolean) => void;
}) {
  const { state, afterRemoval, drafts } = useSession(),
    account = state.account!;
  const { colors } = useTheme();
  const { busy, error, run } = useRequest();
  const [sent, set] = useState(() => drafts.has("myOtp")),
    [code, enter] = useState(""),
    [confirm, type] = useState("");
  useEffect(() => {
    lock(busy);
    return () => lock(false);
  }, [busy, lock]);
  return (
    <>
      <View style={{ gap: 12 }}>
        <AppText variant="h2">기록을 먼저 저장하셨나요?</AppText>
        <Hint>
          탈퇴하면 DAYS 프로필과 인증 계정, 일정·반복 기록, 디데이와 사진, 할
          일·목록·체크리스트, 문서 이력 및 이 기기의 계정 설정을 삭제합니다.
          앱에서 복구할 수 없습니다.
        </Hint>
        <Hint>
          Google Calendar 권한을 철회하고 연결 정보와 일정 사본을 지웁니다.
          Google 계정과 원본 일정, 내려받은 파일은 남습니다. Google 로그인
          권한은 Google 계정에서 별도로 관리해 주세요.
        </Hint>
        <Hint>
          법적 보존 대상과 기간, 백업 파기 기준은 출시 전 확정 예정입니다. 삭제
          도중 실패해도 이미 지워진 사진은 복구되지 않습니다.
        </Hint>
      </View>
      <View style={{ gap: 12 }}>
        <AppText variant="large">{account.email}</AppText>
        <AppButton
          label={sent ? "인증번호 다시 받기" : "이메일 인증번호 받기"}
          onPress={
            busy
              ? undefined
              : () =>
                  void run(async () => {
                    enter("");
                    await removal(account.id);
                    drafts.set("myOtp", true);
                    set(true);
                  })
          }
        />
        {sent && (
          <>
            <AppTextInput
              value={code}
              maxLength={10}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              editable={!busy}
              accessibilityLabel="인증번호"
              placeholder="이메일 인증번호"
              onChangeText={enter}
            />
            <AppText>확인을 위해 ‘회원 탈퇴’를 입력해 주세요.</AppText>
            <AppTextInput
              accessibilityLabel="탈퇴 확인 문구"
              editable={!busy}
              value={confirm}
              onChangeText={type}
            />
            <AppButton
              label="영구 삭제 확인"
              onPress={
                busy || confirm !== "회원 탈퇴" || !/^\d{6,10}$/.test(code)
                  ? undefined
                  : () =>
                      void run(async () => {
                        const proof = code;
                        enter("");
                        await removal(account.id, proof, confirm);
                        await afterRemoval(account.id);
                      })
              }
            />
          </>
        )}
        {busy && <Hint>처리 중입니다. 화면을 닫지 마세요.</Hint>}
        {error && (
          <AppText accessibilityRole="alert" style={{ color: colors.error }}>
            완료 여부를 확인하지 못했습니다. 계정 상태와 연결을 확인하고 새
            인증번호로 다시 시도해 주세요. 일부 사진은 이미 삭제됐을 수
            있습니다.
          </AppText>
        )}
        <TextAction label="취소" onPress={busy ? undefined : close} />
      </View>
    </>
  );
}
