import type { ExpoConfig } from "expo/config";
const brand = require("./src/constants/brand.json");
const config: ExpoConfig = {
  name: brand.name,
  slug: "days",
  owner: "qwesadasd",
  scheme: brand.scheme,
  version: require("./package.json").version,
  icon: "./assets/icon.png",
  userInterfaceStyle: "automatic",
  ios: { bundleIdentifier: brand.identifier },
  android: {
    package: brand.identifier,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON,
    versionCode: 8,
    permissions: ["android.permission.POST_NOTIFICATIONS"],
    adaptiveIcon: {
      foregroundImage: "./assets/mark.png",
      backgroundColor: brand.midnight,
    },
  },
  web: { favicon: "./assets/icon.png" },
  extra: { eas: { projectId: "f4527688-a1c8-4332-a06c-94213f265b3a" } },
  plugins: [
    "./plugins/days-widget/withDaysWidget",
    "./plugins/withNoticeHistory",
    ["expo-notifications", { icon: "./assets/mark.png", color: "#FF9355" }],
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
        backgroundColor: brand.midnight,
        image: "./assets/mark.png",
        imageWidth: 160,
      },
    ],
  ],
};
export default config;
