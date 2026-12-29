import { useEffect, useRef, useState } from "react";
import { AppButton, AppCard, AppText } from "@/components";
import { Hint } from "../account/Parts";
import type { Preferences } from "../../../supabase/functions/_shared/plan";
import {
  diagnose,
  type Action,
  type Report,
} from "@/services/notifications/diagnosis";

export function PushDiagnosis({
  uid,
  p,
  refresh,
}: {
  uid: string;
  p: Preferences;
  refresh: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [report, set] = useState<Report>({});
  const [busy, wait] = useState(false);
  const lock = useRef(false);
  const mounted = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(timer.current);
    };
  }, []);
  async function run(action: Action) {
    if (lock.current) return;
    lock.current = true;
    clearTimeout(timer.current);
    wait(true);
    try {
      const next = await diagnose(uid, p, action);
      if (!mounted.current) return;
      set(next);
      if (action === "repair") refresh();
      if (action === "test" && next.pending)
        timer.current = setTimeout(() => void run("receipt"), 5000);
    } finally {
      lock.current = false;
      if (mounted.current) wait(false);
    }
  }
  if (!open)
    return (
      <AppButton
        label="서버 푸시 진단"
        onPress={() => {
          setOpen(true);
          void run("check");
        }}
      />
    );
  return (
    <AppCard>
      <AppText variant="h3">서버 푸시 진단</AppText>
      {[
        ["설치 버전", report.build],
        ["기기 권한", report.permission],
        ["알림 채널", report.channel],
        ["기기 등록", report.route],
        ["서버 발송 · Ticket", report.ticket],
        ["전송 서비스 · Receipt", report.receipt],
        ["휴대폰 표시", report.os],
      ].map(([label, value]) => (
        <AppText key={label}>
          {label} · {value ?? "미확인"}
        </AppText>
      ))}
      {busy && <Hint>확인하고 있어요…</Hint>}
      {report.error && <Hint error>{report.error}</Hint>}
      <Hint>
        이 기기에만 1분에 한 번 보낼 수 있어요. 알림창에서 같은 번호를 확인해
        주세요. 전송 결과는 15분 이상 걸릴 수 있어요.
      </Hint>
      <AppButton
        label="테스트 알림 1회 보내기"
        onPress={!busy && report.ready ? () => void run("test") : undefined}
      />
      <AppButton
        label="결과 다시 확인"
        onPress={busy ? undefined : () => void run("check")}
      />
      {!report.local && (
        <AppButton
          label="기기 등록 복구"
          onPress={busy ? undefined : () => void run("repair")}
        />
      )}
      <AppButton
        label="진단 닫기"
        onPress={
          busy
            ? undefined
            : () => {
                clearTimeout(timer.current);
                setOpen(false);
              }
        }
      />
    </AppCard>
  );
}
