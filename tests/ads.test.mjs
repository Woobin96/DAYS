import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import withAndroidAds from "../plugins/withAndroidAds.js";
import {
  adSettings,
  consentAllows,
  dayRows,
  demoUnit,
  eligible,
  errorCode,
  sessionAllows,
  showDayBanner,
  slotDelay,
} from "../src/features/ads/policy.ts";
import { initializer, updateConsent } from "../src/features/ads/Consent.ts";
import { ownNative } from "../src/features/ads/resource.ts";

const { preview, store } = JSON.parse(readFileSync("eas.json", "utf8")).build;
const env = preview.env;
const values = {
  app: env.EXPO_PUBLIC_ADMOB_ANDROID_APP_ID,
  home: env.EXPO_PUBLIC_ADMOB_HOME_BANNER_ID,
  dday: env.EXPO_PUBLIC_ADMOB_DDAY_BANNER_ID,
  my: env.EXPO_PUBLIC_ADMOB_MY_NATIVE_ID,
  enabled: env.EXPO_PUBLIC_ADMOB_ENABLED,
};
const positions = ["home", "dday", "my"];

test("Android prebuild keeps the Room constructor once across regenerations", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "days-ads-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "app"));
  const file = join(root, "app/proguard-rules.pro");
  await writeFile(file, "# existing rules");
  const { dangerous } = withAndroidAds(
    { _internal: { projectRoot: process.cwd() } },
    { androidAppId: values.app },
  ).mods.android;
  for (let i = 0; i < 2; i++)
    await dangerous({ modRequest: { platformProjectRoot: root } });
  assert.equal(
    await readFile(file, "utf8"),
    "# existing rules\n-keep class androidx.work.impl.WorkDatabase_Impl { <init>(); }\n",
  );
});

test("Preview Android manifest contains exactly the DAYS AdMob App ID", async (t) => {
  const appId = "ca-app-pub-4361477337885002~8578373607";
  assert.equal(values.app, appId);
  const original = process.env;
  t.after(() => {
    process.env = original;
  });
  process.env = { ...original, ...env, EXPO_NO_DOTENV: "1" };
  const require = createRequire(import.meta.url);
  const { getConfig } = require("expo/config");
  const { compileModsAsync } = require("expo/config-plugins");
  const projectRoot = process.cwd();
  const { exp } = getConfig(projectRoot, { isModdedConfig: true });
  const config = await compileModsAsync(exp, {
    projectRoot,
    platforms: ["android"],
    introspect: true,
  });
  const { manifest } = config._internal.modResults.android.manifest;
  const ids = manifest.application[0]["meta-data"]
    .filter(
      ({ $ }) => $["android:name"] === "com.google.android.gms.ads.APPLICATION_ID",
    )
    .map(({ $ }) => $["android:value"]);
  assert.deepEqual(ids, [appId]);
});

test("ADS-026 · Preview APK and release bundles have no production request path", () => {
  assert.equal(preview.android.buildType, "apk");
  assert.equal(env.EXPO_PUBLIC_ADMOB_TEST_MODE, "true");
  assert.equal(store.env.EXPO_PUBLIC_ADMOB_ENABLED, "false");
  assert.equal(values.home, "ca-app-pub-4361477337885002/8195230220");
  assert.equal(values.home, values.dday);
  assert.equal(values.my, "ca-app-pub-4361477337885002/1829754549");
  const testIds = { ADAPTIVE_BANNER: "test-banner", NATIVE: "test-native" };
  for (const testMode of [undefined, "true", "false", "0", "TRUE"]) {
    assert.equal(adSettings({ ...values, testMode }).testMode, true);
    assert.deepEqual(
      positions.map((p) => demoUnit(p, testIds)),
      ["test-banner", "test-banner", "test-native"],
    );
  }
});

test("ADS-012/021–027 · missing IDs, entitlement, session and platform fail closed", () => {
  for (const name of positions) {
    const ok = adSettings(values);
    assert.equal(eligible(ok, true, "free", name), true);
    for (const rights of ["checking", "removed"])
      assert.equal(eligible(ok, true, rights, name), false);
    for (const invalid of [undefined, "", "false", "bad", values.app]) {
      assert.equal(
        eligible(
          adSettings({ ...values, [name]: invalid }),
          true,
          "free",
          name,
        ),
        false,
      );
      assert.equal(
        eligible(
          adSettings({ ...values, enabled: invalid }),
          true,
          "free",
          name,
        ),
        false,
      );
    }
    assert.equal(
      eligible(adSettings({ ...values, app: values.home }), true, "free", name),
      false,
    );
    assert.equal(eligible(ok, false, "free", name), false);
  }
  assert.equal(sessionAllows(true, false, true), true);
  for (const flags of [
    [true, true, true],
    [false, false, true],
    [true, false, false],
  ])
    assert.equal(sessionAllows(...flags), false);
});

test("ADS-005–011 · single full row after three visible non-hero cards in either direction", () => {
  for (const columns of [1, 2]) {
    for (let n = 0; n < 20; n++) {
      const cards = Array.from({ length: n }, (_, i) => i);
      for (const sorted of [
        cards,
        cards.toReversed(),
        cards.filter((i) => i % 2 === 0),
      ]) {
        const shown = dayRows(
          sorted,
          columns,
          showDayBanner(sorted.length, false, false),
        ).flat();
        assert.deepEqual(
          shown,
          sorted.length < 3
            ? sorted
            : [...sorted.slice(0, 3), "banner", ...sorted.slice(3)],
        );
        for (const [editing, drag] of [
          [true, false],
          [true, true],
          [false, true],
        ]) {
          assert.deepEqual(
            dayRows(
              sorted,
              columns,
              showDayBanner(sorted.length, editing, drag),
            ).flat(),
            sorted,
          );
        }
        assert.deepEqual(dayRows(sorted, columns, false).flat(), sorted);
      }
    }
  }
});

test("ADS-001/011 · set request configuration first, share one initialization including failures", async () => {
  for (const state of [0, 1]) {
    const calls = [];
    const sdk = {
      MaxAdContentRating: { PG: "PG" },
      InitializationState: { AdapterInitializationStateReady: 1 },
      default: () => ({
        setRequestConfiguration: async (config) => calls.push(config),
        initialize: async () => {
          calls.push("init");
          return [{ state }];
        },
      }),
    };
    const init = initializer(() => sdk);
    const first = init();
    assert.equal(first, init());
    if (state) assert.equal(await first, sdk);
    else await assert.rejects(first, { code: "no-ready-adapter" });
    assert.equal(first, init());
    assert.deepEqual(calls, [{ maxAdContentRating: "PG" }, "init"]);
  }
});

test("ADS-018–020 · UMP refresh, required form, options, denial and error", async () => {
  const calls = [];
  const api = {
    requestInfoUpdate: async () => calls.push("update"),
    loadAndShowConsentFormIfRequired: async () => calls.push("form"),
    showPrivacyOptionsForm: async () => calls.push("options"),
    getConsentInfo: async () => {
      calls.push("read");
      return { status: "OBTAINED", canRequestAds: true };
    },
  };
  assert.equal(
    consentAllows(await updateConsent(api, false, () => true)),
    true,
  );
  await updateConsent(api, true, () => true);
  assert.deepEqual(calls, ["update", "form", "read", "options", "read"]);
  assert.equal(
    consentAllows(await updateConsent(api, false, () => false)),
    false,
  );
  assert.equal(calls.at(-1), "update");
  for (const status of ["REQUIRED", "UNKNOWN", "OBTAINED", "NOT_REQUIRED"]) {
    assert.equal(consentAllows({ status, canRequestAds: false }), false);
    assert.equal(
      consentAllows({ status, canRequestAds: true }),
      ["OBTAINED", "NOT_REQUIRED"].includes(status),
    );
  }
  for (const method of [
    "requestInfoUpdate",
    "loadAndShowConsentFormIfRequired",
    "getConsentInfo",
    "showPrivacyOptionsForm",
  ]) {
    await assert.rejects(
      updateConsent(
        {
          ...api,
          [method]: async () => {
            throw Error("offline");
          },
        },
        method === "showPrivacyOptionsForm",
        () => true,
      ),
    );
  }
});

test("ADS-013–017/024 · no fill, late arrival and teardown release resources without retry", async () => {
  for (const late of [false, true]) {
    let released = 0,
      shown = 0;
    const ad = {
      headline: "headline",
      mediaContent: {},
      callToAction: "cta",
      destroy() {
        released++;
      },
    };
    const dispose = ownNative(
      Promise.resolve(ad),
      () => shown++,
      () => {},
    );
    if (late) dispose();
    await Promise.resolve();
    dispose();
    assert.equal(shown, late ? 0 : 1);
    assert.equal(released, 1);
  }
  const errors = [];
  for (const code of ["no-fill", "network-error"]) {
    const dispose = ownNative(
      Promise.reject({ code, message: "private" }),
      assert.fail,
      (e) => errors.push(e),
    );
    await Promise.resolve();
    dispose();
  }
  assert.deepEqual(errors, ["no-fill", "network-error"]);
  assert.equal(errorCode({ message: "private" }), "unknown");
  assert.equal(errorCode({ code: "https://private?token=value" }), "unknown");
  assert.equal(slotDelay(1100, 31000), 29900);
  assert.equal(slotDelay(32000, 31000), 500);
});
