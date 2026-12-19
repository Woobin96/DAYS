import { useEffect } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSession } from "@/features/auth/Session";
import { queueHistory } from "@/services/notifications/link";

export default function NotificationLink() {
  const { history } = useLocalSearchParams<{ history?: string }>();
  const { state } = useSession();
  const router = useRouter();
  useEffect(() => {
    router.replace(state.status === "AUTHENTICATED" ? "/" : "/login");
    if (typeof history === "string") queueHistory(history);
  }, [history, router, state.status]);
  return null;
}
