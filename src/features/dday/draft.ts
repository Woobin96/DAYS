import { useSession } from "../auth/Session";
import type { DayItem } from "@/services/dday/model";
import type { Photo } from "@/services/dday/images";

// React Native can suspend the tab tree during the return from the photo picker.
export type PendingDay = {
  original: DayItem;
  draft: DayItem;
  edit: boolean;
  custom: string;
  photo?: Photo;
  pending?: Promise<Photo | undefined>;
  more: boolean;
};
export function useDayDraft() {
  const { drafts } = useSession();
  return { current: drafts.get("dday") as PendingDay | undefined, drafts };
}
