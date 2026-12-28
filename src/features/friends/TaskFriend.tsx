import { progress } from "@/services/task/logic";
import type { TaskRow } from "@/services/task/model";
import { completionPose } from "@/services/friends/state";
import { useFriends } from "./Store";
import { Companion } from "./Sprite";
export function useCompletion(rows: TaskRow[], day: string, more: boolean) {
  const { reaction } = useFriends();
  const { total, done } = progress(rows, day);
  const confirmed = reaction?.pose === "HAPPY" && reaction.taskDate === day;
  return completionPose(total, done, confirmed && !more);
}
export function TaskFriend({
  rows,
  day,
  more,
}: {
  rows: TaskRow[];
  day: string;
  more: boolean;
}) {
  const pose = useCompletion(rows, day, more);
  return (
    <Companion route="/task" pose={pose ?? (rows.length ? "IDLE" : "EMPTY")} />
  );
}
