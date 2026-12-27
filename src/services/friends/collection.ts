import {
  secret,
  secretIds,
  secrets,
  type FriendId,
  type SecretId,
} from "./registry.ts";
export type Collection = {
  owner: string;
  count: number;
  awards: { id: SecretId; seen: boolean }[];
};
export function collection(raw: unknown, owner: string): Collection {
  const value = raw as Collection;
  if (
    !value ||
    value.owner !== owner ||
    !Number.isSafeInteger(value.count) ||
    value.count < 0 ||
    !Array.isArray(value.awards)
  )
    throw Error("collection");
  const expected = secretIds.filter(
    (id) => value.count >= secrets[id].threshold,
  );
  if (
    value.awards.length !== expected.length ||
    value.awards.some(
      (a, i) => !a || a.id !== expected[i] || typeof a.seen !== "boolean",
    )
  )
    throw Error("awards");
  return value;
}
export function available(data: Collection | undefined, id: FriendId) {
  return !secret(id) || !!data?.awards.some((a) => a.id === id);
}
export function progress(count: number | undefined, target: number) {
  return count === undefined ? null : Math.min(count, target);
}
export function nextFriend(data: Collection) {
  return secretIds.find((id) => !available(data, id));
}
export function announcement(data: Collection | undefined) {
  return data?.awards.find((a) => !a.seen)?.id;
}
