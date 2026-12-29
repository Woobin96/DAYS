/* global __dirname */
const {
  AndroidConfig,
  withAndroidManifest,
  withMainApplication,
  withDangerousMod,
} = require("expo/config-plugins");
const { cp, mkdir, readFile, rm, writeFile } = require("node:fs/promises");
const path = require("node:path");
const brand = require("../../src/constants/brand.json");

// RemoteViews are inflated by the launcher, which may use a different night mode.
// Pin the existing resource palette only for an explicit in-app theme override.
async function writeWidgetThemes(res) {
  for (const mode of ["light", "dark"]) {
    const folder = mode === "dark" ? "values-night" : "values";
    const colors = await readFile(
      path.join(res, folder, "days_widget_colors.xml"),
      "utf8",
    );
    const palette = new Map(
      Array.from(
        colors.matchAll(
          /<color name="(days_widget_\w+)">(#[0-9A-Fa-f]+)<\/color>/g,
        ),
        ([, token, value]) => [token, value],
      ),
    );
    for (const file of [
      "drawable/background",
      "layout/date",
      "layout/row",
      "layout/panel",
      "layout/routine",
    ]) {
      const [dir, name] = file.split("/");
      const base = path.join(res, dir, "days_widget_" + name);
      const xml = await readFile(base + ".xml", "utf8");
      const variant = xml
        .replace(/@color\/(days_widget_\w+)/g, (_, token) => {
          if (!palette.has(token)) throw Error("Missing widget color " + token);
          return palette.get(token);
        })
        .replaceAll(
          "@drawable/days_widget_background",
          "@drawable/days_widget_background_" + mode,
        );
      await writeFile(base + "_" + mode + ".xml", variant);
    }
  }
}

module.exports = function withDaysWidget(config) {
  const pkg = config.android?.package;
  if (
    !/^[a-zA-Z]\w*(\.[a-zA-Z]\w*)+$/.test(pkg ?? "") ||
    typeof config.scheme !== "string" ||
    !/^[a-z][a-z0-9+.-]*$/.test(config.scheme)
  ) {
    throw Error(
      "DAYS widget requires an Android application ID and one URI scheme",
    );
  }
  const scheme = config.scheme;
  const name = pkg + ".widget.DaysDateWidget";
  config = withMainApplication(config, (mod) => {
    const marker = "PackageList(this).packages.apply {";
    const registration = "add(" + pkg + ".widget.WidgetPackage())";
    if (!mod.modResults.contents.includes(marker))
      throw Error("Unsupported DAYS MainApplication");
    if (!mod.modResults.contents.includes(registration))
      mod.modResults.contents = mod.modResults.contents.replace(
        marker,
        marker + "\n          " + registration,
      );
    return mod;
  });
  config = withAndroidManifest(config, (mod) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(
      mod.modResults,
    );
    // Replace only this provider on incremental prebuild. Preserve Expo receivers.
    app.receiver = (app.receiver ?? []).filter(
      (r) => r.$["android:name"] !== name,
    );
    app.receiver.push({
      $: {
        "android:name": name,
        "android:label": "@string/days_widget_label",
        "android:exported": "false",
      },
      "intent-filter": [
        {
          action: [
            {
              $: {
                "android:name": "android.appwidget.action.APPWIDGET_UPDATE",
              },
            },
          ],
        },
      ],
      "meta-data": [
        {
          $: {
            "android:name": "android.appwidget.provider",
            "android:resource": "@xml/days_widget_info",
          },
        },
      ],
    });
    const labels = [
      "디데이",
      "오늘의 일정",
      "오늘의 할 일",
      "월간 캘린더 · 4×4",
      "Overview",
      "OUR DAYS",
      "ROUTINE",
    ];
    ["Day", "Today", "Task", "Month", "Overview", "Together", "Routine"].forEach(
      (type, i) => {
        const component = pkg + ".widget." + type + "Widget";
        app.receiver = app.receiver.filter(
          (r) => r.$["android:name"] !== component,
        );
        app.receiver.push({
          $: {
            "android:name": component,
            "android:exported": "false",
            "android:label": "DAYS · " + labels[i],
          },
          "intent-filter": [
            {
              action: [
                {
                  $: {
                    "android:name": "android.appwidget.action.APPWIDGET_UPDATE",
                  },
                },
                ...(type === "Month" || type === "Together" || type === "Routine"
                  ? [
                      "DATE_CHANGED",
                      "TIME_SET",
                      "TIMEZONE_CHANGED",
                      "CONFIGURATION_CHANGED",
                      "BOOT_COMPLETED",
                      "MY_PACKAGE_REPLACED",
                    ].map((action) => ({
                      $: { "android:name": "android.intent.action." + action },
                    }))
                  : []),
              ],
            },
          ],
          "meta-data": [
            {
              $: {
                "android:name": "android.appwidget.provider",
                "android:resource": "@xml/days_widget_" + type.toLowerCase(),
              },
            },
          ],
        });
      },
    );
    return mod;
  });

  return withDangerousMod(config, [
    "android",
    async (mod) => {
      const root = path.join(
        mod.modRequest.platformProjectRoot,
        "app/src/main",
      );
      const dest = path.join(root, "java", ...pkg.split("."), "widget");
      await mkdir(dest, { recursive: true });
      for (const name of [
        "DaysDateWidget.kt",
        "Dashboard.kt",
        "Month.kt",
        "MonthRenderer.kt",
        "TogetherWidget.kt",
        "RoutineWidget.kt",
      ]) {
        const template = await readFile(path.join(__dirname, name), "utf8");
        await writeFile(
          path.join(dest, name),
          template
            .replaceAll("__DAYS_PACKAGE__", pkg)
            .replaceAll("__DAYS_SCHEME__", scheme),
        );
      }
      // All files under res use a days_widget_ prefix. Never replace the host res directory.
      await cp(path.join(__dirname, "res"), path.join(root, "res"), {
        recursive: true,
      });
      // Incremental prebuild leaves the retired selection drawable referencing a removed color.
      await rm(path.join(root, "res/drawable/days_widget_selection.xml"), {
        force: true,
      });
      await writeWidgetThemes(path.join(root, "res"));
      const zone = brand.zone;
      if (!/^[A-Za-z0-9_+/-]+$/.test(zone))
        throw Error("Invalid widget time zone");
      await writeFile(
        path.join(root, "res/values/days_widget_zone.xml"),
        `<resources><string name="days_widget_zone" translatable="false">${zone}</string></resources>\n`,
      );
      return mod;
    },
  ]);
};
