import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { PNG } from "pngjs";
import xcode from "xcode";
import native from "../plugins/friends-push/withFriendsPush.js";
import { ids } from "../src/services/friends/registry.ts";
import { friendArtwork } from "../supabase/functions/_shared/friends-push.ts";
import { plan, defaults } from "../supabase/functions/_shared/plan.ts";

const origin = "https://static.invalid";
const profile = { id: "owner", character_id: "momo", character_enabled: true };
const lookup =
  (patch = {}) =>
  async () => ({ ...profile, ...patch });

test("FP-001..003 standard and hidden IDs resolve to transparent pixel-perfect assets", async () => {
  for (const id of ids) {
    const packet = await friendArtwork(
      "owner",
      true,
      origin,
      lookup({ character_id: id }),
    );
    assert.deepEqual(packet, {
      richContent: { image: origin + "/friends-push/v1/" + id + ".png" },
      mutableContent: true,
    });
    const png = PNG.sync.read(
      readFileSync("public" + new URL(packet.richContent.image).pathname),
    );
    const src = PNG.sync.read(readFileSync("assets/friends/" + id + ".png"));
    assert.equal(png.width, 128);
    assert.equal(png.height, 128);
    assert.equal(png.data[3], 0);
    for (let i = 0; i < 128 * 128; i++) {
      const original = Math.floor(i / 512) * 32 + Math.floor((i % 128) / 4);
      assert.equal(
        png.data.readUInt32BE(i * 4),
        src.data.readUInt32BE(original * 4),
      );
    }
  }
});

test("FP-004/005/013/020/025 opt-out, missing config, invalid profiles, account mismatch and timeout are text only", async () => {
  let reads = 0;
  for (const [enabled, cdn] of [
    [false, origin],
    [undefined, origin],
    [true, undefined],
    [true, "http://x"],
    [true, "https://a@b"],
    [true, origin + "/?email=x"],
  ]) {
    assert.equal(
      await friendArtwork("owner", enabled, cdn, async () => {
        reads++;
        return profile;
      }),
      undefined,
    );
  }
  assert.equal(reads, 0);
  for (const read of [
    lookup({ character_id: null }),
    lookup({ character_id: "../a" }),
    lookup({ character_enabled: false }),
    lookup({ id: "another" }),
    async () => null,
    async () => {
      throw Error();
    },
    () => new Promise(() => {}),
  ])
    assert.equal(await friendArtwork("owner", true, origin, read), undefined);
});

test("FP-006/007/009/010/026 artwork does not affect notice plan, even for 06:00 Seoul all-day rules", () => {
  const date = "2027-01-01";
  for (const [kind, item] of [
    ["calendar", { all_day: true, start_date: date, timezone: defaults.zone }],
    ["google", { start: { date } }],
    ["google", { start: { dateTime: date + "T06:00:00+09:00" } }],
    ["task", { due_date: date }],
    ["dday", { target_date: date }],
  ]) {
    const row = {
      source: "fixture",
      calendar_id: "",
      kind,
      item,
      clock: "06:00",
      offsets: [0],
    };
    const send = (show_friend) =>
      plan(
        [row],
        { ...defaults, show_friend },
        Date.parse("2026-12-31"),
        Date.parse("2027-01-02"),
      );
    assert.deepEqual(send(true), send(false));
    assert.equal(send(true)[0]?.scheduled_at, "2026-12-31T21:00:00.000Z", kind);
  }
});

test("FP-024 Expo SDK template generates one embedded service target and packaged resources", (t) => {
  const root = mkdtempSync(join(tmpdir(), "days-extension-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const pbx = join(root, "project.pbxproj");
  writeFileSync(
    pbx,
    execFileSync("tar", [
      "-xOf",
      "node_modules/expo/template.tgz",
      "package/ios/HelloWorld.xcodeproj/project.pbxproj",
    ]),
  );
  const config = {
    ios: { bundleIdentifier: "test.days", buildNumber: "18" },
    version: "0.2.8",
  };
  for (let n = 0; n < 2; n++) {
    const project = xcode.project(pbx);
    project.parseSync();
    native.install(project, ".", root, config);
    writeFileSync(pbx, project.writeSync());
  }
  const project = xcode.project(pbx);
  project.parseSync();
  const o = project.hash.project.objects;
  const targets = Object.values(o.PBXNativeTarget).filter(
    (t) => t.name === '"DaysFriendsService"',
  );
  assert.equal(targets.length, 1);
  assert.equal(project.getFirstTarget().firstTarget.dependencies.length, 1);
  const copy = Object.values(o.PBXCopyFilesBuildPhase).find(
    (p) => Number(p.dstSubfolderSpec) === 13,
  );
  assert.equal(
    o.PBXBuildFile[copy.files[0].value].fileRef,
    targets[0].productReference,
  );
  const resources = targets[0].buildPhases
    .map((p) => o.PBXResourcesBuildPhase[p.value])
    .find(Boolean);
  assert.equal(resources.files.length, ids.length);
  for (const id of ids)
    assert.deepEqual(
      readFileSync(join(root, "DaysFriendsService", id + ".png")),
      readFileSync("public/friends-push/v1/" + id + ".png"),
    );
});
