import { supabase } from "../auth/client";
import { indexRoutine, type Routine } from "./model";
export class RoutineError extends Error {}
export type Action =
  | "create"
  | "edit"
  | "archive"
  | "restore"
  | "pause"
  | "resume"
  | "delete"
  | "mark"
  | "subscribe";
async function request(account: string, action: Action | "read", data: object) {
  const { data: result, error } = await supabase().rpc("days_routine", {
    action,
    p: { ...data, account },
  });
  if (error)
    throw new RoutineError(
      error.code === "PGRST202"
        ? "지금은 루틴을 이용할 수 없습니다. 잠시 후 다시 시도해 주세요."
        : error.code === "P0002"
          ? "다른 변경이 있어요. 최신 기록을 확인해 주세요."
          : error.code === "42501"
            ? "로그인과 커플 연결 상태를 확인해 주세요."
            : "루틴을 반영하지 못했어요. 연결과 입력값을 확인해 주세요.",
    );
  return result;
}
export async function readRoutines(user: string) {
  const result: Routine[] = await request(user, "read", {});
  return result.map(indexRoutine);
}
export async function writeRoutine(user: string, action: Action, data: object) {
  return (await request(user, action, data)) as string;
}
