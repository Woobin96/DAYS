import { Clipboard, Linking, Platform } from "react-native";
import Constants from "expo-constants";
import { mailto, supportEmail } from "./contact";
import { googlePolicy } from "./documents";

export const openGooglePolicy = () => Linking.openURL(googlePolicy);

function deviceInfo() {
  if (Platform.OS === "android")
    return {
      os: `Android ${Platform.constants.Release}`,
      model: Platform.constants.Model,
    };
  if (Platform.OS === "ios")
    return {
      os: `iOS ${Platform.Version}`,
      model: Constants.platform?.ios?.model || "확인 불가",
    };
  return { os: "웹 · 직접 입력", model: "직접 입력" };
}

export async function composeEmail(version: string, report: boolean) {
  const url = mailto(version, report ? deviceInfo() : undefined);
  if (Platform.OS === "web") window.location.href = url;
  else await Linking.openURL(url);
}

export async function copyEmail() {
  if (Platform.OS === "web") await navigator.clipboard.writeText(supportEmail);
  else Clipboard.setString(supportEmail);
}
