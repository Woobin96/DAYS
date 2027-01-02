import type { ExpoConfig } from "expo/config";
const brand = require("./src/constants/brand.json");
const appId = process.env.EXPO_PUBLIC_ADMOB_ANDROID_APP_ID ?? "";
// GMA's Android ContentProvider requires valid metadata even if ads are off.
const androidAppId = /^ca-app-pub-\d{16}~\d{10}$/.test(appId)
  ? appId
  : "ca-app-pub-3940256099942544~3347511713";
const config: ExpoConfig = {
  name: brand.name,
  slug: "days",
  owner: "qwesadasd",
  scheme: brand.scheme,
  version: require("./package.json").version,
  icon: "./assets/brand/days-icon.png",
  userInterfaceStyle: "automatic",
  ios: { buildNumber: "21", bundleIdentifier: brand.identifier },
  android: {
    package: brand.identifier,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON,
    versionCode: 24,
    permissions: ["android.permission.POST_NOTIFICATIONS"],
    adaptiveIcon: {
      foregroundImage: "./assets/brand/days-adaptive-foreground.png",
      backgroundImage: "./assets/brand/days-adaptive-background.png",
      monochromeImage: "./assets/brand/days-monochrome.png",
    },
  },
  web: { favicon: "./public/day-split/icon-512.png" },
  extra: { eas: { projectId: "f4527688-a1c8-4332-a06c-94213f265b3a" } },
  plugins: [
    ["./plugins/withAndroidAds", { androidAppId }],
    "./plugins/days-widget/withDaysWidget",
    "./plugins/withNoticeHistory",
    "./plugins/friends-push/withFriendsPush",
    [
      "expo-notifications",
      { icon: "./assets/brand/days-notification.png", color: "#FF9355" },
    ],
    "expo-router",
    "expo-font",
    [
      "expo-image-picker",
      {
        photosPermission: "디데이 배경으로 선택한 사진을 사용합니다.",
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
    "expo-secure-store",
    "expo-web-browser",
    [
      "expo-splash-screen",
      {
        backgroundColor: "#17181C",
        image: "./assets/brand/intro-blank.png",
        imageWidth: 160,
      },
    ],
  ],
};
export default config;
