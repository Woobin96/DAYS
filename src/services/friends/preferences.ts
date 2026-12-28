import { friends, type FriendId } from "./registry.ts";

export const initial = {
  character_id: null as FriendId | null,
  character_custom_name: null as string | null,
  character_enabled: true,
  character_animation_enabled: true,
  character_widget_enabled: true,
  character_onboarding_completed: false,
};
export type Preferences = typeof initial;
export type RecordVersion = Preferences & { character_revision: number };
export const columns = [...Object.keys(initial), "character_revision"].join(
  ",",
);
export const friendKey = (owner: string) => "days.friends.v1." + owner;

export function cleanName(raw: string) {
  const value = raw.normalize("NFC").trim();
  if (
    !value ||
    [...value].length > 12 ||
    /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(raw)
  )
    return null;
  return value;
}
export function decode(raw: unknown): RecordVersion | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as RecordVersion;
  if (!Number.isSafeInteger(r.character_revision) || r.character_revision < 0)
    return null;
  if (
    r.character_id !== null &&
    (typeof r.character_id !== "string" ||
      !Object.hasOwn(friends, r.character_id))
  )
    return null;
  const name = r.character_custom_name;
  if (
    name !== null &&
    (!r.character_id || typeof name !== "string" || cleanName(name) !== name)
  )
    return null;
  for (const key of Object.keys(initial) as (keyof Preferences)[]) {
    if (typeof initial[key] === "boolean" && typeof r[key] !== "boolean")
      return null;
  }
  return { ...fields(r), character_revision: r.character_revision };
}
export function fields(r: Preferences): Preferences {
  return {
    character_id: r.character_id,
    character_custom_name: r.character_custom_name,
    character_enabled: r.character_enabled,
    character_animation_enabled: r.character_animation_enabled,
    character_widget_enabled: r.character_widget_enabled,
    character_onboarding_completed: r.character_onboarding_completed,
  };
}
export function same(a: Preferences, b: Preferences) {
  return (Object.keys(initial) as (keyof Preferences)[]).every(
    (k) => a[k] === b[k],
  );
}
export function choose(
  p: Preferences,
  id: FriendId,
  keepName: boolean,
): Preferences {
  return {
    ...fields(p),
    character_id: id,
    character_custom_name:
      id === p.character_id || keepName ? p.character_custom_name : null,
    character_onboarding_completed: true,
  };
}
