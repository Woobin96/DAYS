import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import withWidget from "../plugins/days-widget/withDaysWidget.js";
import brand from "../src/constants/brand.json" with { type: "json" };

const { XML } = createRequire(import.meta.url)("expo/config-plugins");
const plugin = withWidget({
  android: { package: brand.identifier },
  scheme: brand.scheme,
});
const { manifest, dangerous } = plugin.mods.android;

test("Android 위젯 등록을 반복해도 receiver는 하나이며 다른 등록은 유지한다", async () => {
  const other = {
    $: { "android:name": "expo.modules.notifications.ExistingReceiver" },
  };
  const app = { $: { "android:name": ".MainApplication" }, receiver: [other] };
  const modResults = { manifest: { application: [app] } };
  for (let i = 0; i < 2; i++) await manifest({ modRequest: {}, modResults });
  assert.equal(app.receiver.length, 9);
  for (const kind of [
    "Day",
    "Today",
    "Task",
    "Month",
    "Overview",
    "Together",
    "Routine",
  ]) {
    assert(
      app.receiver.some(
        (r) =>
          r.$["android:name"] ===
            brand.identifier + ".widget." + kind + "Widget" &&
          r.$["android:exported"] === "false",
      ),
    );
  }
  assert.deepEqual(app.receiver[0], other);
  const month = app.receiver.find((r) =>
    r.$["android:name"].endsWith(".MonthWidget"),
  );
  const actions = month["intent-filter"][0].action.map(
    (a) => a.$["android:name"],
  );
  for (const event of [
    "TIMEZONE_CHANGED",
    "BOOT_COMPLETED",
    "DATE_CHANGED",
    "CONFIGURATION_CHANGED",
  ]) {
    assert(actions.includes("android.intent.action." + event));
  }
  const widget = app.receiver[1];
  assert.equal(
    widget.$["android:name"],
    brand.identifier + ".widget.DaysDateWidget",
  );
  assert.equal(widget.$["android:exported"], "false");
  assert.equal(
    widget["intent-filter"][0].action[0].$["android:name"],
    "android.appwidget.action.APPWIDGET_UPDATE",
  );
  assert.equal(
    widget["meta-data"][0].$["android:resource"],
    "@xml/days_widget_info",
  );
  assert.deepEqual(Object.keys(modResults.manifest), ["application"]);
});

test("Prebuild 복사본을 재생성해도 호스트 리소스 및 패키지와 스킴을 보존한다", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "days-widget-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, "app/src/main");
  const host = join(dir, "res/values/strings.xml");
  await mkdir(join(dir, "res/values"), { recursive: true });
  await writeFile(host, "<resources/>");
  const generate = async () =>
    dangerous({ modRequest: { platformProjectRoot: root } });
  await generate();
  const kotlin = join(
    dir,
    "java",
    ...brand.identifier.split("."),
    "widget/DaysDateWidget.kt",
  );
  const source = await readFile(kotlin, "utf8");
  assert(source.includes("package " + brand.identifier + ".widget"));
  assert(source.includes('Uri.parse("' + brand.scheme + ':///")'));
  assert(!source.includes("__DAYS_"));
  await writeFile(kotlin, "stale");
  const retired = join(dir, "res/drawable/days_widget_selection.xml");
  await writeFile(retired, "<shape/>");
  await generate();
  await assert.rejects(readFile(retired), { code: "ENOENT" });
  for (const file of ["Month.kt", "MonthRenderer.kt"]) {
    const code = await readFile(join(kotlin, "..", file), "utf8");
    assert(code.includes("package " + brand.identifier + ".widget"));
    assert(!code.includes("__DAYS_"));
  }
  assert.equal(await readFile(kotlin, "utf8"), source);
  assert.equal(await readFile(host, "utf8"), "<resources/>");
  const xml = async (path) =>
    XML.parseXMLAsync(await readFile(join(dir, "res", path + ".xml"), "utf8"));
  const info = (await xml("xml/days_widget_info"))["appwidget-provider"].$;
  assert.equal(info["android:initialLayout"], "@layout/days_widget_date");
  assert.equal(info["android:updatePeriodMillis"], "0");
  const layout = (await xml("layout/days_widget_date")).LinearLayout;
  assert.equal(layout.$["android:id"], "@android:id/background");
  assert.equal(layout.TextClock.length, 2);
  for (const clock of layout.TextClock) {
    assert.equal(clock.$["android:timeZone"], "@string/days_widget_zone");
    assert.equal(
      clock.$["android:format12Hour"],
      clock.$["android:format24Hour"],
    );
  }
  assert.equal(
    (await xml("values/days_widget_zone")).resources.string[0]._,
    brand.zone,
  );
});

test("잘못된 패키지 경로 및 스킴은 파일을 쓰기 전에 거부한다", () => {
  for (const [pkg, scheme] of [
    ["../other", "days"],
    [brand.identifier, 'days"'],
    [brand.identifier, undefined],
  ]) {
    assert.throws(() => withWidget({ android: { package: pkg }, scheme }));
  }
});
test("여덟 위젯 모두 전용 샘플 레이아웃과 PNG를 선택기에 제공한다", async () => {
  const root = new URL("../plugins/days-widget/res/", import.meta.url);
  for (const kind of [
    "info",
    "day",
    "today",
    "task",
    "month",
    "overview",
    "together",
    "routine",
  ]) {
    const name = "days_widget_preview_" + kind;
    const xml = await readFile(
      new URL("xml/days_widget_" + kind + ".xml", root),
      "utf8",
    );
    assert(xml.includes('android:previewImage="@drawable/' + name + '"'));
    assert(xml.includes('android:previewLayout="@layout/' + name + '"'));
    const layout = await readFile(
      new URL("layout/" + name + ".xml", root),
      "utf8",
    );
    assert((await XML.parseXMLAsync(layout)).LinearLayout);
    const png = await readFile(
      new URL("drawable-nodpi/" + name + ".png", root),
    );
    assert.equal(png.subarray(1, 4).toString(), "PNG");
    assert(png.readUInt32BE(16) >= 320 && png.readUInt32BE(20) >= 300);
    if (kind === "month") {
      const dark = await readFile(
        new URL("drawable-night-nodpi/" + name + ".png", root),
      );
      assert(dark.subarray(0, 24).equals(png.subarray(0, 24)));
      assert(!dark.equals(png));
    }
  }
});
