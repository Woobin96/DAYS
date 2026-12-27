import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "../auth/Session";
import { readCollection, markSeen } from "@/services/friends/remote";
import { collection, type Collection } from "@/services/friends/collection";
import type { FriendId } from "@/services/friends/registry";
import { backoff } from "@/services/friends/sync";

export function useCollection(
  owner: string,
  preview: boolean,
  offline: boolean,
  active: boolean,
) {
  const { drafts } = useSession();
  const key = "attendance-v1-" + owner;
  const [data, set] = useState<Collection | undefined>(
    () => drafts.get(key) as Collection | undefined,
  );
  const [failed, fail] = useState(false);
  const [fresh, confirm] = useState(false);
  const [request, tick] = useState(0);
  const refresh = useCallback(() => tick((x) => x + 1), []);
  const attempts = useRef(0);
  const version = useRef(0);
  const dismissed = useRef(new Set<FriendId>());
  useEffect(() => {
    if (preview || !active || offline) {
      confirm(false);
      attempts.current = 0;
      return;
    }
    const ticket = ++version.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void readCollection(owner)
      .then((raw) => {
        if (ticket !== version.current) return;
        const result = collection(raw, owner);
        for (const item of [...result.basic, ...result.awards])
          if (dismissed.current.has(item.id)) item.seen = true;
        if (!result.admin) drafts.set(key, result);
        else drafts.delete(key);
        const delay = raw.refreshMs;
        if (Number.isFinite(delay) && delay > 0 && delay <= 86400000)
          timer = setTimeout(() => {
            confirm(false);
            refresh();
          }, delay + 500);
        set(result);
        confirm(true);
        fail(false);
        attempts.current = 0;
      })
      .catch((err) => {
        if (ticket !== version.current) return;
        confirm(false);
        fail(true);
        if (__DEV__)
          console.warn(
            "Friend attendance RPC",
            /^(?:PGRST\d+|[A-Z0-9]{5}|empty|collection|awards)$/.test(
              err?.message,
            )
              ? err.message
              : "network or schema",
          );
        if (attempts.current < 6)
          timer = setTimeout(refresh, backoff(attempts.current++));
      });
    return () => {
      version.current++;
      clearTimeout(timer);
    };
  }, [owner, preview, offline, active, request, drafts, key, refresh]);
  async function acknowledge(id: FriendId) {
    await markSeen(owner, id);
    dismissed.current.add(id);
    set(
      (prev) =>
        prev && {
          ...prev,
          basic: prev.basic.map((item) =>
            item.id === id ? { ...item, seen: true } : item,
          ),
          awards: prev.awards.map((item) =>
            item.id === id ? { ...item, seen: true } : item,
          ),
        },
    );
    refresh();
  }
  return {
    data:
      data?.owner === owner
        ? data.admin && (!fresh || offline || !active)
          ? { ...data, admin: false }
          : data
        : undefined,
    failed,
    fresh: fresh && !offline && active,
    refresh,
    acknowledge,
    preview,
  };
}
