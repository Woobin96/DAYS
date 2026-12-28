import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect } from "react";
import { useSession } from "@/features/auth/Session";
import { pending } from "@/services/together/invite";
import { LoadingIndicator } from "@/components";
export default function Invite() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const router = useRouter(),
    { state } = useSession();
  useEffect(() => {
    let active = true;
    void pending(/^[a-f0-9]{32}$/.test(code) ? code : "")
      .catch(() => null)
      .then(() => {
        if (active) router.replace(state.account ? "/my?invite=1" : "/login");
      });
    return () => {
      active = false;
    };
  }, [code, router, state.account]);
  return <LoadingIndicator />;
}
