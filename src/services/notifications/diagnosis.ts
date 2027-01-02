import {
  applicationId,
  nativeApplicationVersion,
  nativeBuildVersion,
} from "expo-application";
import brand from "@/constants/brand.json";
import { Platform } from "react-native";
import { digestStringAsync, CryptoDigestAlgorithm } from "expo-crypto";
import { storage } from "@/storage/session";
import { supabase } from "../auth/client";
import {
  channel,
  type Preferences,
} from "../../../supabase/functions/_shared/plan";
import {
  assertActive,
  isLocal,
  installationToken,
  probeKey,
  observeTest,
  invalidateRegistration,
  syncDelivery,
  permission,
} from "./device";

import type { Variant } from "../../../supabase/functions/_shared/push";

export const testTypes: Record<Variant, string> = {
  text: "텍스트",
  emoji: "이모지",
  friend: "FRIENDS",
  combined: "이모지 + FRIENDS",
  dday: "D-Day",
  anniversary: "100일 기념일",
};
type Diagnostics = {
  variant: Variant;
  at: string;
  zone: string;
  character: string;
  active: boolean;
  display: boolean;
  image: boolean;
  emoji: boolean;
  url: string;
  payload: Record<string, unknown>;
};
export type Action = "check" | "repair" | "test" | "receipt";
export type Report = {
  smart?: boolean;
  upcoming?: { kind: string; at: string; zone: string } | null;
  diagnostics?: Diagnostics;
  build?: string;
  permission?: string;
  channel?: string;
  route?: string;
  ticket?: string;
  receipt?: string;
  os?: string;
  error?: string;
  ready?: boolean;
  pending?: boolean;
  local?: boolean;
};
type Proof = {
  diagnostics?: Diagnostics;
  id: string;
  ticket: string;
  proof: string;
  expires: number;
};
const messages: Record<string, string> = {
  disabled: "MY에서 전체 알림을 켜 주세요.",
  denied: "기기 설정에서 DAYS 알림을 허용해 주세요.",
  blocked: "이 카테고리가 차단됐어요. 기기 설정에서 직접 허용해 주세요.",
  missing: "채널이 없어요. 기기 등록 복구를 눌러 주세요.",
  channel: "서버와 기기 채널이 달라요. 설정을 새로고침해 주세요.",
  session: "로그인 상태를 확인한 뒤 다시 시도해 주세요.",
  device: "현재 로그인에 등록된 기기가 없어요. 기기 등록 복구를 눌러 주세요.",
  mismatch: "이 설치본과 서버의 토큰이 달라요. 기기 등록 복구를 눌러 주세요.",
  registration:
    "기기를 등록하지 못했어요. 네트워크와 로그인 상태를 확인해 주세요.",
  native:
    Platform.OS === "android"
      ? "FCM 토큰 발급 실패 · Google Play 서비스와 APK의 Firebase 설정을 확인해 주세요."
      : "APNs 기기 등록에 실패했어요.",
  expo: "Expo 토큰 발급 실패 · 네트워크와 프로젝트 설정을 확인해 주세요.",
  package: "DAYS 설치본에서 확인해 주세요. Expo Go는 지원하지 않아요.",
  project: "빌드에 EAS 프로젝트 ID가 없어요.",
  limit: "마지막 발송 시도에서 1분 뒤 다시 시도해 주세요.",
  DeviceNotRegistered: "기기 토큰이 만료됐어요. 기기 등록 복구를 눌러 주세요.",
  InvalidCredentials: "푸시 서비스 인증에 실패했어요. 관리자에게 알려 주세요.",
  MismatchSenderId: "FCM 발신자와 APK의 Firebase 프로젝트가 달라요.",
  MessageRateExceeded: "요청이 많아요. 잠시 후 다시 시도해 주세요.",
  HTTP401: "Expo 발송 인증에 실패했어요.",
  HTTP403: "Expo 발송 권한이 없어요.",
  delivery: "Expo 발송 요청이 거절됐어요.",
  uncertain: "발송 결과가 불확실해요. 자동 재발송하지 않아요.",
  expired: "테스트 조회가 만료됐거나 기기 등록이 변경됐어요.",
  setup: "서버 진단 기능의 배포 버전과 설정을 확인해 주세요.",
  lookup: "Receipt 조회에 실패했어요. 나중에 결과만 다시 확인해 주세요.",
  storage: "이 기기에 테스트 결과를 저장하지 못했어요.",
  network: "연결을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.",
};
const observed = {
  opened: "알림을 눌러 열었어요",
  shown: "시스템 알림창에서 확인됨",
  received: "앱 수신 확인 · 표시 여부 미확인",
  unknown: "표시 증거 없음 · 미수신 확정 불가",
  unavailable: "알림창 조회 불가",
};
async function request(
  action: Exclude<Action, "repair">,
  owner: string,
  digest: string,
  extra: object = {},
) {
  assertActive(owner);
  const { data, error } = await supabase().functions.invoke(
    "notifications/" + action,
    { body: { owner, digest, ...extra } },
  );
  assertActive(owner);
  if (error || !data) {
    const status = error?.context?.status;
    if (status === 404 || status === 403) throw Error("setup");
    if (status === 401) throw Error("session");
    throw Error(action === "test" ? "uncertain" : "network");
  }
  return data;
}
export async function diagnose(
  uid: string,
  p: Preferences,
  action: Action,
  variant: Variant = "combined",
): Promise<Report> {
  const report: Report = {};
  try {
    assertActive(uid);
    if (Platform.OS === "web") throw Error("platform");
    const os =
      require("expo-notifications") as typeof import("expo-notifications");
    report.build =
      (nativeApplicationVersion ?? "버전 미확인") +
      " (" +
      (nativeBuildVersion ?? "?") +
      ")";
    if (applicationId !== brand.identifier) throw Error("package");
    const local = await isLocal(uid);
    report.local = local;
    const status = await permission(p);
    report.permission =
      status === "granted"
        ? "허용"
        : status === "limited"
          ? "일부 허용"
          : "권한 필요";
    if (status !== "granted" && status !== "limited") throw Error("denied");
    if (!p.enabled) throw Error("disabled");
    const channelId = channel(p);
    if (Platform.OS === "android" && Number(Platform.Version) >= 26) {
      const c = await os.getNotificationChannelAsync(channelId);
      report.channel = channelId;
      if (!c || c.id !== channelId) throw Error("missing");
      if (c.importance === os.AndroidImportance.NONE) throw Error("blocked");
      report.channel +=
        c.importance < os.AndroidImportance.HIGH
          ? " · 팝업 제한 가능"
          : " · 사용 가능";
    } else report.channel = "대상 아님";
    if (local) {
      report.route = "기기 예약 중 · 서버 푸시로 전환해 주세요.";
      return report;
    }
    if (action === "repair") {
      assertActive(uid);
      invalidateRegistration();
      await syncDelivery(uid, p, status);
    }
    assertActive(uid);
    const token = await installationToken();
    report.route = "Expo 토큰 발급 · 서버 확인 중";
    const digest = await digestStringAsync(CryptoDigestAlgorithm.SHA256, token);
    const check = await request("check", uid, digest, {
      inspect: action === "check",
    });
    if (check.error) throw Error(check.error);
    if (check.channelId !== channelId) throw Error("channel");
    report.route = "현재 설치본과 서버 등록 일치";
    report.ready = true;
    report.smart = check.smart === true;
    report.upcoming = check.upcoming;
    const key = probeKey(uid);
    let probe: Proof | undefined;
    if (action === "test") {
      if (await isLocal(uid)) throw Error("device");
      const sent = await request("test", uid, digest, { channelId, variant });
      report.diagnostics = sent.diagnostics;
      if (sent.error) throw Error(sent.error);
      if (
        !sent.queued ||
        !sent.id ||
        !sent.proof ||
        !sent.ticket ||
        !sent.expires
      )
        throw Error("uncertain");
      report.ticket = "Expo 접수 완료";
      probe = {
        diagnostics: sent.diagnostics,
        id: sent.id,
        ticket: sent.ticket,
        proof: sent.proof,
        expires: sent.expires,
      };
      await Promise.resolve(storage.setItem(key, JSON.stringify(probe))).catch(
        () => {
          throw Error("storage");
        },
      );
    } else {
      const stored = await storage.getItem(key);
      if (stored) probe = JSON.parse(stored);
    }
    if (!probe) return report;
    if (probe.expires <= Date.now()) {
      await storage.removeItem(key);
      return report;
    }
    report.diagnostics = probe.diagnostics;
    report.ticket = "접수 완료 · " + probe.id.slice(0, 8);
    report.os = observed[await observeTest(uid, probe.id)];
    if (action === "test") {
      report.receipt = "확인 대기";
      report.pending = true;
      return report;
    }
    const result = await request("receipt", uid, digest, {
      id: probe.id,
      proof: probe.proof,
      ticket: probe.ticket,
      expires: probe.expires,
    });
    report.receipt =
      result.receipt === "accepted"
        ? "전송 서비스 접수 완료"
        : result.receipt === "failed"
          ? "전송 실패"
          : "확인 대기";
    report.pending = result.receipt === "pending";
    if (result.error) {
      if (result.error === "expired") await storage.removeItem(key);
      if (result.error === "DeviceNotRegistered") report.ready = false;
      throw Error(result.error);
    }
  } catch (e) {
    const code = e instanceof Error ? e.message : "network";
    if (
      [
        "DeviceNotRegistered",
        "channel",
        "session",
        "device",
        "mismatch",
      ].includes(code)
    )
      report.ready = false;
    report.error = Object.hasOwn(messages, code)
      ? messages[code]
      : messages.network;
    if (report.route?.endsWith("확인 중"))
      report.route = "서버 일치 여부 미확인";
  }
  return report;
}
