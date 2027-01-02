const withAds = require("react-native-google-mobile-ads/app.plugin").default;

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
  return { ...config, mods: { ...config.mods, android } };
};
