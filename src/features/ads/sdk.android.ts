import Constants from "expo-constants";
import { TurboModuleRegistry } from "react-native";

export const supported = Constants.executionEnvironment !== "storeClient";
export function loadSDK(): typeof import("react-native-google-mobile-ads") {
  if (!supported || !TurboModuleRegistry.get("RNGoogleMobileAdsModule"))
    throw new Error("missing-native-module");
  return require("react-native-google-mobile-ads");
}
