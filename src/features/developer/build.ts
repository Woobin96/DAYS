import { Platform } from "react-native";
import * as Application from "expo-application";
import Constants from "expo-constants";
const native =
  Platform.OS !== "web" && Constants.executionEnvironment !== "storeClient";
export const version =
  (native && Application.nativeApplicationVersion) ||
  Constants.expoConfig?.version ||
  "확인 불가";
export const build = native
  ? (Application.nativeBuildVersion ?? "확인 불가")
  : Platform.OS === "web"
    ? "웹 · 해당 없음"
    : "Expo Go · 해당 없음";
