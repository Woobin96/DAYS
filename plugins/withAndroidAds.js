const withAds = require("react-native-google-mobile-ads/app.plugin").default;
const { withDangerousMod } = require("expo/config-plugins");
const { readFile, appendFile } = require("node:fs/promises");
const { join } = require("node:path");

// The upstream plugin also writes Info.plist. Only register its Android mods.
module.exports = (config, { androidAppId }) => {
  const android = withAds(
    { ...config, mods: { android: config.mods?.android } },
    {
      androidAppId,
      androidSdk: "classic",
      delayAppMeasurementInit: true,
    },
  ).mods.android;
  return withDangerousMod({ ...config, mods: { ...config.mods, android } }, [
    "android",
    async (mod) => {
      // Room instantiates WorkManager's database by reflection before JS starts.
      const rule = "-keep class androidx.work.impl.WorkDatabase_Impl { <init>(); }";
      const file = join(mod.modRequest.platformProjectRoot, "app/proguard-rules.pro");
      if (!(await readFile(file, "utf8")).split(/\r?\n/).includes(rule))
        await appendFile(file, `\n${rule}\n`);
      return mod;
    },
  ]);
};
