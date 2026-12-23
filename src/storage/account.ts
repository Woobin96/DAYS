import { friendKey } from "@/services/friends/preferences";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Image } from "expo-image";
import { Platform } from "react-native";
import { parseSettings, type Settings } from "@/services/account/settings";
const key = (user: string) => "days.settings." + user;
export async function preferences(user: string) {
  return parseSettings(await AsyncStorage.getItem(key(user)));
}
export function savePreferences(user: string, value: Settings) {
  return AsyncStorage.setItem(key(user), JSON.stringify(value));
}
const viewKeys = (user: string) => [
  "days.calendar.mode." + user,
  "days.dday.view." + user,
  "days.dday.view." + user + ".sort",
  "days.tasks." + user,
];
export async function viewOptions(user: string) {
  const pairs = await AsyncStorage.multiGet(viewKeys(user));
  return Object.fromEntries(
    pairs.map(([, v], i) => [
      ["calendarMode", "ddayLayout", "ddaySort", "taskView"][i],
      v,
    ]),
  );
}
export async function clearViews(user: string) {
  await AsyncStorage.multiRemove([
    key(user),
    friendKey(user),
    ...viewKeys(user),
  ]);
}
export async function clearImages() {
  if (Platform.OS !== "web")
    await Promise.allSettled([
      Image.clearMemoryCache(),
      Image.clearDiskCache(),
    ]);
}
