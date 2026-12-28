import test from "node:test";
import assert from "node:assert/strict";
import {
  collection,
  available,
  announcement,
  progress,
  nextFriend,
} from "../src/services/friends/collection.ts";
import { secretIds, secrets, ids } from "../src/services/friends/registry.ts";
import { initial, choose } from "../src/services/friends/preferences.ts";
import { entryState, stage } from "../src/services/friends/sync.ts";

test("entry waits for a verified decision, accepts owner cache on failure and never infers completion from a choice", () => {
  const draft = stage("A", null, { character_id: "momo" });
  assert.equal(entryState(false, false, false, false, null), "loading");
  assert.equal(entryState(false, true, false, false, draft), "loading");
  assert.equal(entryState(false, true, true, false, null), "retry");
  assert.equal(entryState(false, true, false, true, null), "retry");
  assert.equal(entryState(false, true, true, false, draft), "choose");
  assert.equal(entryState(false, true, false, true, draft), "choose");
  const confirmed = stage("A", draft, choose(draft.value, "momo", false));
  assert.equal(entryState(false, true, true, false, confirmed), "home");
  const skipped = stage("A", null, {
    ...initial,
    character_onboarding_completed: true,
  });
  assert.equal(entryState(false, true, true, false, skipped), "home");
  assert.equal(skipped.value.character_id, null);
  assert.equal(entryState(true, true, false, false, null), "home");
});
test("server grant identity, count and order are mandatory, locks are closed while fetching", () => {
  assert.deepEqual(secretIds, ["phoenix", "draco", "ghosty"]);
  assert.deepEqual(
    secretIds.map((id) => secrets[id].threshold),
    [10, 30, 50],
  );
  assert.equal(ids.filter((id) => available(undefined, id)).length, 0);
  assert.equal(progress(undefined, 10), null);
  for (const count of [0, 9, 10, 11, 29, 30, 31, 49, 50, 51, 999]) {
    const total = [10, 30, 50].filter((n) => count >= n).length;
    const awards = secretIds.slice(0, total).map((id) => ({ id, seen: false }));
    const state = collection(
      {
        owner: "A",
        count,
        awards,
        days: 0,
        date: "2026-12-27",
        admin: false,
        basic: [],
      },
      "A",
    );
    assert.equal(ids.filter((id) => available(state, id)).length, total);
    assert.equal(nextFriend(state), secretIds[total]);
    for (const award of awards) {
      assert.equal(announcement(state), award.id);
      award.seen = true;
    }
    assert.equal(announcement(state), undefined);
    assert.equal(progress(count, 10), Math.min(count, 10));
    assert.throws(() => collection(state, "B"));
  }
  for (const [count, awards] of [
    [-1, []],
    [50, []],
    [9, [{ id: "phoenix", seen: false }]],
    [10, [{ id: "draco", seen: false }]],
    [
      30,
      [
        { id: "phoenix", seen: true },
        { id: "phoenix", seen: false },
      ],
    ],
  ])
    assert.throws(() =>
      collection(
        {
          owner: "A",
          count,
          awards,
          days: 0,
          date: "2026-12-27",
          admin: false,
          basic: [],
        },
        "A",
      ),
    );
});
test("attendance grants are separate from developer visibility and secret rewards", () => {
  const base = {
    owner: "A",
    days: 7,
    date: "2026-12-27",
    count: 0,
    awards: [],
    admin: false,
    basic: [
      { id: "momo", seen: true, step: null, source: "LEGACY" },
      { id: "bit", seen: false, step: 7, source: "ATTENDANCE" },
    ],
  };
  const state = collection(base, "A");
  assert.equal(announcement(state), "bit");
  assert.deepEqual(
    ids.filter((id) => available(state, id)),
    ["momo", "bit"],
  );
  assert.equal(
    ids.filter((id) => available({ ...state, admin: true }, id)).length,
    12,
  );
  assert.equal(available(state, "ghosty"), false);
  for (const change of [
    { id: "ghosty" },
    { id: "momo" },
    { step: 14 },
    { step: 6 },
  ]) {
    assert.throws(() =>
      collection(
        { ...base, basic: [base.basic[0], { ...base.basic[1], ...change }] },
        "A",
      ),
    );
  }
});
