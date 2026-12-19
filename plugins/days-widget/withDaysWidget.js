const {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
} = require("expo/config-plugins");
const { cp, mkdir, readFile, writeFile } = require("node:fs/promises");
const path = require("node:path");
const brand = require("../../src/constants/brand.json");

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
      const template = await readFile(
        path.join(__dirname, "DaysDateWidget.kt"),
        "utf8",
      );
      await writeFile(
        path.join(dest, "DaysDateWidget.kt"),
        template
          .replaceAll("__DAYS_PACKAGE__", pkg)
          .replaceAll("__DAYS_SCHEME__", scheme),
      );
      // All files under res use a days_widget_ prefix. Never replace the host res directory.
      await cp(path.join(__dirname, "res"), path.join(root, "res"), {
        recursive: true,
      });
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
