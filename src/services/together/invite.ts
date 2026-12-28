import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
const key = "days.invite";
export async function pending(code?: string) {
  if (Platform.OS === "web") {
    if (code) sessionStorage.setItem(key, code);
    else if (code === "") sessionStorage.removeItem(key);
    return sessionStorage.getItem(key);
  }
  if (code !== undefined)
    await (code
      ? SecureStore.setItemAsync(key, code)
      : SecureStore.deleteItemAsync(key));
  return SecureStore.getItemAsync(key);
}
