import type { ExpoConfig } from "expo/config";
const brand = require("./src/constants/brand.json");
const config: ExpoConfig = {
  name: brand.name,
  slug: "days",
  scheme: brand.scheme,
  version: require("./package.json").version,
  icon: "./assets/icon.png",
  userInterfaceStyle: "automatic",
  ios: { bundleIdentifier: brand.identifier },
  android: {
    package: brand.identifier,
    adaptiveIcon: {
      foregroundImage: "./assets/mark.png",
      backgroundColor: brand.midnight,
    },
  },
  web: { favicon: "./assets/icon.png" },
  plugins: [
    "expo-router",
    "expo-font",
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
