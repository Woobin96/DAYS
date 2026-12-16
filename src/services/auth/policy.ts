export const setup =
  "Supabase 설정이 필요합니다. 프로젝트 URL과 공개 키를 확인해 주세요.";
export const insecureWeb =
  "로그인하려면 localhost 또는 HTTPS 주소로 접속해 주세요.";
export const expired = "로그인 세션이 만료되었습니다. 다시 로그인해 주세요.";
export const invalidLink =
  "인증 링크가 만료되었거나 유효하지 않습니다. 같은 기기와 브라우저에서 새 링크를 열어 주세요.";
export const network = "네트워크 연결을 확인한 후 다시 시도해 주세요.";
export function message(error: unknown, link = false) {
  const e = error as { code?: string; status?: number; name?: string };
  if (
    e?.status === 0 ||
    Number(e?.status) >= 500 ||
    e?.name === "AuthRetryableFetchError" ||
    e?.name === "AbortError"
  )
    return network;
  if (e?.status === 429) return "요청이 많습니다. 잠시 후 다시 시도해 주세요.";
  if (e?.code === "cancelled") return "로그인이 취소되었습니다.";
  if (e?.code === "config") return setup;
  if (e?.code === "insecure_web") return insecureWeb;
  if (
    [
      "expired",
      "refresh_token_not_found",
      "refresh_token_already_used",
      "session_not_found",
      "session_expired",
      "bad_jwt",
    ].includes(e?.code ?? "")
  )
    return expired;
  if (e?.code === "email_not_confirmed")
    return "이메일 인증을 먼저 완료해 주세요.";
  if (e?.code === "invalid_credentials")
    return "이메일 또는 비밀번호를 확인해 주세요.";
  if (e?.code === "weak_password")
    return "서버의 비밀번호 보안 기준을 충족하는 비밀번호를 사용해 주세요.";
  if (e?.code === "same_password")
    return "기존과 다른 비밀번호를 입력해 주세요.";
  if (e?.code === "profile")
    return "프로필을 확인할 수 없습니다. 연결과 프로필 설정을 확인해 주세요.";
  if (link || e?.code === "otp_expired") return invalidLink;
  return "요청을 처리할 수 없습니다. 잠시 후 다시 시도해 주세요.";
}
export type FormKind = "login" | "signup" | "forgot" | "reset";
export type Fields = {
  email: string;
  password: string;
  confirm: string;
  nickname: string;
};
export function validate(kind: FormKind, values: Fields) {
  const errors: Partial<Fields> = {};
  if (
    kind !== "reset" &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())
  )
    errors.email = "이메일 형식을 확인해 주세요.";
  if (kind === "signup" && !values.nickname.trim())
    errors.nickname = "닉네임을 입력해 주세요.";
  if (kind === "login" && !values.password)
    errors.password = "비밀번호를 입력해 주세요.";
  if (kind === "signup" || kind === "reset") {
    if (Array.from(values.password).length < 8)
      errors.password = "비밀번호를 8자 이상 입력해 주세요.";
    if (values.password !== values.confirm)
      errors.confirm = "비밀번호가 일치하지 않습니다.";
  }
  return errors;
}
export function callbackCode(params: Record<string, unknown>) {
  if (params.error === "access_denied") throw { code: "cancelled" };
  const code = params.code;
  if (
    params.error ||
    params.error_code ||
    typeof code !== "string" ||
    !/^[a-zA-Z0-9_-]{8,512}$/.test(code)
  )
    throw { code: "link" };
  return code;
}
export function singleExchange<T>(exchange: (code: string) => Promise<T>) {
  const pending = new Map<string, Promise<T>>();
  return (code: string) => {
    const existing = pending.get(code);
    if (existing) return existing;
    const result = exchange(code).finally(() => pending.delete(code));
    pending.set(code, result);
    return result;
  };
}
