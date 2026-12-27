import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "../auth/Session";
import { readCollection, markSeen } from "@/services/friends/remote";
import { collection, type Collection } from "@/services/friends/collection";
import type { SecretId } from "@/services/friends/registry";
import { backoff } from "@/services/friends/sync";

export function useCollection(
  owner: string,
  preview: boolean,
  offline: boolean,
  active: boolean,
) {
  const { drafts } = useSession();
  const key = "confirmed-friends-" + owner;
  const [data, set] = useState<Collection | undefined>(
    () => drafts.get(key) as Collection | undefined,
  );
  const [failed, fail] = useState(false);
  const [fresh, confirm] = useState(false);
  const [request, tick] = useState(0);
  const refresh = useCallback(() => tick((x) => x + 1), []);
  const attempts = useRef(0);
  const version = useRef(0);
  const dismissed = useRef(new Set<SecretId>());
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
        for (const item of result.awards)
          if (dismissed.current.has(item.id)) item.seen = true;
        drafts.set(key, result);
        set(result);
        confirm(true);
        fail(false);
        attempts.current = 0;
      })
      .catch(() => {
        if (ticket !== version.current) return;
        fail(true);
        if (attempts.current < 6)
          timer = setTimeout(refresh, backoff(attempts.current++));
      });
    return () => {
      version.current++;
      clearTimeout(timer);
    };
  }, [owner, preview, offline, active, request, drafts, key, refresh]);
  async function acknowledge(id: SecretId) {
    await markSeen(owner, id);
    dismissed.current.add(id);
    set(
      (prev) =>
        prev && {
          ...prev,
          awards: prev.awards.map((item) =>
            item.id === id ? { ...item, seen: true } : item,
          ),
        },
    );
    refresh();
  }
  return { data, failed, fresh, refresh, acknowledge, preview };
}
