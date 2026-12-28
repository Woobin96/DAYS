import { supabase } from "../auth/client";
import { randomUUID } from "expo-crypto";
export async function call<T>(user: string, action: string, payload: object) {
  const { data, error } = await supabase().rpc("days_together", {
    action,
    p: { ...payload, account: user },
  });
  if (error)
    throw Error(
      error.code === "P0002"
        ? "다른 변경이 있거나 분할된 일정입니다. 닫고 최신 내용을 확인해 주세요."
        : error.code === "PGRST202"
          ? "커플 서비스 설정이 필요합니다."
          : "요청을 처리하지 못했습니다. 연결과 권한을 확인해 주세요.",
    );
  return data as T;
}
export async function upload(pair: string, user: string, bytes: ArrayBuffer) {
  const path = pair + "/" + user + "/" + randomUUID() + ".jpg";
  const { error } = await supabase()
    .storage.from("days-diary")
    .upload(path, bytes, { contentType: "image/jpeg" });
  if (error) throw Error("사진 저장에 실패했습니다.");
  return path;
}
export async function download(path: string) {
  const { data, error } = await supabase()
    .storage.from("days-diary")
    .download(path);
  if (error) throw Error();
  return new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = no;
    r.readAsDataURL(data);
  });
}
