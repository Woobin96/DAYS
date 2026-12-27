import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { ids, poses } from "../src/services/friends/registry.ts";
import {
  cleanName,
  decode,
  initial,
  choose,
} from "../src/services/friends/preferences.ts";
import { resolvePose, completionPose } from "../src/services/friends/state.ts";
import {
  restore,
  stage,
  reconcile,
  backoff,
} from "../src/services/friends/sync.ts";
import { localClock } from "../src/utils/dates.ts";

test("DAYS FRIENDS names, skip, restoration, reselection and corrupt data", () => {
  assert.equal(cleanName("  모모 123  "), "모모 123");
  assert.equal(cleanName("𐐀".repeat(12)), "𐐀".repeat(12));
  for (const name of [" ", "a\nb", "a\t", "\u202E", "\u200B", "𐐀".repeat(13)])
    assert.equal(cleanName(name), null);
  const skipped = stage("A", null, { character_onboarding_completed: true });
  assert.equal(
    restore("A", JSON.stringify(skipped)).value.character_onboarding_completed,
    true,
  );
  assert.equal(restore("B", JSON.stringify(skipped)), null);
  assert.equal(restore("A", "!"), null);
  for (const id of ids) {
    const local = stage("A", skipped, choose(skipped.value, id, false));
    assert.equal(stage("A", local, choose(local.value, id, false)), local);
    const named = stage("A", local, { character_custom_name: "타래" });
    const other = ids.find((i) => i !== id);
    assert.equal(choose(named.value, other, false).character_custom_name, null);
    assert.equal(
      choose(named.value, other, true).character_custom_name,
      "타래",
    );
    assert.equal(decode({ ...local.value, character_id: "unknown" }), null);
  }
});
test("revision conflict, offline replay, duplicate delivery, account and session isolation", async () => {
  const value = stage("A", null, choose(initial, "bit", false));
  let server = { ...initial, character_revision: 0 },
    writes = 0;
  const remote = {
    async read() {
      return server;
    },
    async write(owner, base, p) {
      assert.equal(owner, "A");
      assert.equal(base, server.character_revision);
      writes++;
      server = { ...p, character_revision: base + 1 };
      return server;
    },
  };
  await assert.rejects(reconcile("B", value, remote, () => true));
  await assert.rejects(reconcile("A", value, remote, () => false));
  await assert.rejects(
    reconcile("A", value, { ...remote, read: async () => null }, () => true),
  );
  assert.equal(writes, 0);
  const saved = await reconcile(
    "A",
    restore("A", JSON.stringify(value)),
    remote,
    () => true,
  );
  assert.equal(saved.snapshot.pending, false);
  assert.deepEqual(await reconcile("A", value, remote, () => true), saved);
  assert.equal(writes, 1);
  const change = stage("A", saved.snapshot, { character_enabled: false });
  server = {
    ...server,
    character_revision: 2,
    character_widget_enabled: false,
  };
  const result = await reconcile("A", change, remote, () => true);
  assert.equal(result.conflict.value.character_revision, 2);
  assert.equal(result.snapshot.pending, true);
  assert.equal(writes, 1);
  assert.equal(backoff(0), 2000);
  assert.equal(backoff(200), 60000);
});
test("state precedence, strict times, cancelled events, DST and success-only celebrations", () => {
  const now = Date.parse("2026-03-08T06:55:00Z");
  const busy = {
    startsAt: "2026-03-08T00:30:00-05:00",
    endsAt: "2026-03-08T03:30:00-04:00",
    allDay: false,
  };
  const next = { ...busy, startsAt: new Date(now + 1800000).toISOString() };
  const base = { hour: 13, now, remaining: 0, events: [] };
  assert.equal(localClock(new Date(now + 300000), "America/New_York").hour, 3);
  const pose = (patch) => resolvePose({ ...base, ...patch });
  assert.equal(pose({}), "EMPTY");
  for (const hour of [6, 10]) assert.equal(pose({ hour }), "MORNING");
  for (const hour of [23, 5]) assert.equal(pose({ hour }), "SLEEP");
  for (const e of [
    { ...busy, deleted: true },
    { ...busy, endsAt: busy.startsAt },
    { ...busy, cancelled: true },
    { ...busy, startsAt: "wrong" },
  ])
    assert.equal(pose({ events: [e] }), "EMPTY");
  assert.equal(pose({ events: [{ ...busy, allDay: true }] }), "IDLE");
  assert.equal(pose({ events: [busy], now: Date.parse(busy.endsAt) }), "IDLE");
  assert.equal(pose({ events: [next] }), "UPCOMING");
  const input = { events: [next, busy], hour: 5 };
  for (const [patch, expected] of [
    [{}, "BUSY"],
    [{ loading: true }, "LOADING"],
    [{ offline: true }, "OFFLINE"],
    [{ dday: true }, "DDAY"],
    [{ reaction: "COMPLETE" }, "COMPLETE"],
    [{ reaction: "ERROR" }, "ERROR"],
    [{ hidden: true }, null],
  ]) {
    Object.assign(input, patch);
    assert.equal(pose(input), expected);
  }
  assert.equal(completionPose(0, 0, false), undefined);
  assert.equal(completionPose(2, 2, false), undefined);
  assert.equal(completionPose(2, 1, true), "HAPPY");
  assert.equal(completionPose(2, 2, true), "COMPLETE");
});

function pixels(path, w, h) {
  const b = readFileSync(path);
  assert.equal(b.readUInt32BE(16), w);
  assert.equal(b.readUInt32BE(20), h);
  assert.equal(b[25], 6);
  const raw = inflateSync(b.subarray(41, 41 + b.readUInt32BE(33)));
  assert.equal(raw.length, (w * 4 + 1) * h);
  return (x, y) => raw.readUInt32BE(y * (w * 4 + 1) + 1 + x * 4);
}
test("12 sprites · 144 poses · 576 frames · matching native pixels", () => {
  assert.equal(ids.length, 12);
  assert.equal(poses.length, 12);
  const silhouettes = new Set();
  const kt = readFileSync("plugins/days-widget/Dashboard.kt", "utf8");
  assert(kt.includes(poses.join(", ")));
  for (const id of ids) {
    const still = pixels("assets/friends/" + id + ".png", 32, 32);
    if (["phoenix", "draco", "ghosty"].includes(id)) {
      const mask = pixels("assets/friends/" + id + "-locked.png", 32, 32);
      const colors = new Set();
      for (let y = 0; y < 32; y++)
        for (let x = 0; x < 32; x++) {
          assert.equal(!!mask(x, y), !!still(x, y));
          if (mask(x, y)) colors.add(mask(x, y));
        }
      assert.equal(colors.size, 1);
    }
    const app = pixels("assets/friends/" + id + "-frames.png", 384, 1152);
    const native = pixels(
      "plugins/days-widget/res/drawable-nodpi/days_friend_" + id + ".png",
      32,
      384,
    );
    assert(kt.includes('"' + id + '" to R.drawable.days_friend_' + id));
    for (let row = 0; row < poses.length; row++) {
      const frames = new Set();
      for (let f = 0; f < 4; f++) {
        const sample = [];
        for (let y = 0; y < 32; y++)
          for (let x = 0; x < 32; x++) {
            const v = app((f * 32 + x) * 3, (row * 32 + y) * 3);
            assert.equal(v, app((f * 32 + x) * 3 + 2, (row * 32 + y) * 3 + 2));
            if (f === 0) assert.equal(v, native(x, row * 32 + y));
            if (f === 0 && row === 0) assert.equal(v, still(x, y));
            assert([0, 255].includes(v & 255));
            sample.push(v);
          }
        assert(
          sample.filter(Boolean).length > 140 &&
            sample.filter(Boolean).length < 900,
        );
        frames.add(sample.join(","));
        if (row === 0 && f === 0)
          silhouettes.add(sample.map((v) => +!!v).join(""));
      }
      assert(frames.size > 1, id + " " + poses[row]);
    }
  }
  assert.equal(silhouettes.size, 12);
});
