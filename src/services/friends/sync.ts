import {
  decode,
  fields,
  initial,
  same,
  type Preferences,
  type RecordVersion,
} from "./preferences.ts";
export type Snapshot = {
  owner: string;
  value: RecordVersion;
  pending: boolean;
};
export type Remote = {
  read: (owner: string) => Promise<unknown>;
  write: (owner: string, base: number, p: Preferences) => Promise<unknown>;
};
export function restore(owner: string, raw: string | null): Snapshot | null {
  try {
    const saved = JSON.parse(raw ?? "null");
    const value = decode(saved?.value);
    if (value && saved.owner === owner && typeof saved.pending === "boolean")
      return { owner, value, pending: saved.pending };
  } catch {}
  return null;
}
export function stage(
  owner: string,
  old: Snapshot | null,
  edit: Partial<Preferences>,
): Snapshot {
  if (old && old.owner !== owner) throw Error("owner");
  const value = decode({
    character_revision: 0,
    ...initial,
    ...old?.value,
    ...edit,
  });
  if (!value) throw Error("invalid");
  if (old && same(old.value, value)) return old;
  return { owner, value, pending: true };
}
// A timed-out write may already have committed. Read the canonical value before retry.
export async function reconcile(
  owner: string,
  local: Snapshot | null,
  remote: Remote,
  live: () => boolean,
) {
  if (!live() || (local && local.owner !== owner)) throw Error("owner");
  const current = decode(await remote.read(owner));
  if (!live() || !current) throw Error("invalid");
  const server: Snapshot = { owner, value: current, pending: false };
  if (local && local.value.character_revision > current.character_revision)
    throw Error("stale");
  if (!local?.pending || same(local.value, current))
    return { snapshot: server };
  if (local.value.character_revision !== current.character_revision)
    return { snapshot: local, conflict: server };
  const result = decode(
    await remote.write(owner, current.character_revision, fields(local.value)),
  );
  if (
    !live() ||
    !result ||
    result.character_revision <= current.character_revision ||
    !same(result, local.value)
  )
    throw Error("retry");
  return { snapshot: { owner, value: result, pending: false } };
}
export const backoff = (attempt: number) =>
  Math.min(60000, 2000 * 2 ** Math.min(5, attempt));

// The protected route has already verified auth and the profile. Wait for a
// server decision before trusting a cached first-run flag on a new session.
export function entryState(
  preview: boolean,
  ready: boolean,
  checked: boolean,
  offline: boolean,
  state: Snapshot | null,
) {
  if (preview) return "home";
  if (!ready || (!offline && !checked)) return "loading";
  if (!state) return "retry";
  return state.value.character_onboarding_completed ? "home" : "choose";
}
