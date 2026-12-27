import {
  ids,
  secret,
  secretIds,
  secrets,
  type FriendId,
  type SecretId,
} from "./registry.ts";
export type Collection = {
  owner: string;
  count: number;
  days: number;
  date: string;
  admin: boolean;
  basic: {
    id: FriendId;
    seen: boolean;
    source: "INITIAL" | "LEGACY" | "ATTENDANCE";
    step: number | null;
  }[];
  awards: { id: SecretId; seen: boolean }[];
};
export function collection(raw: unknown, owner: string): Collection {
  const value = raw as Collection;
  if (
    !value ||
    value.owner !== owner ||
    !Number.isSafeInteger(value.count) ||
    value.count < 0 ||
    !Array.isArray(value.awards) ||
    typeof value.admin !== "boolean" ||
    !Number.isSafeInteger(value.days) ||
    value.days < 0 ||
    !/^\d{4}-\d\d-\d\d$/.test(value.date) ||
    !Array.isArray(value.basic) ||
    new Set(value.basic.map((x) => x.id)).size !== value.basic.length ||
    value.basic.some(
      (x, i) =>
        !ids.includes(x.id) ||
        secret(x.id) ||
        typeof x.seen !== "boolean" ||
        (i === 0
          ? !["INITIAL", "LEGACY"].includes(x.source) ||
            x.step !== null ||
            !x.seen
          : x.source !== "ATTENDANCE" ||
            x.step !== 7 * i ||
            x.step > value.days),
    )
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
  return (
    !!data &&
    (data.admin ||
      data.basic.some((a) => a.id === id) ||
      data.awards.some((a) => a.id === id))
  );
}
export function progress(count: number | undefined, target: number) {
  return count === undefined ? null : Math.min(count, target);
}
export function nextFriend(data: Collection) {
  return secretIds.find((id) => !available(data, id));
}
export function announcement(data: Collection | undefined) {
  return (
    data?.basic.find((a) => !a.seen)?.id ??
    data?.awards.find((a) => !a.seen)?.id
  );
}
