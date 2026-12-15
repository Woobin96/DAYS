import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { chunkStore } from "./chunks";
const options = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};
export const storage =
  Platform.OS === "web"
    ? {
        getItem: (k: string) => localStorage.getItem(k),
        setItem: (k: string, v: string) => localStorage.setItem(k, v),
        removeItem: (k: string) => localStorage.removeItem(k),
      }
    : chunkStore({
        getItem: (k) => SecureStore.getItemAsync(k, options),
        setItem: (k, v) => SecureStore.setItemAsync(k, v, options),
        removeItem: (k) => SecureStore.deleteItemAsync(k, options),
      });
// Recovery verifiers must survive opening the email. Recovery sessions must not.
export function recoveryStorage() {
  const transient = new Map<string, string>();
  return {
    getItem: (k: string) =>
      k.endsWith("-code-verifier")
        ? storage.getItem(k)
        : (transient.get(k) ?? null),
    setItem: (k: string, v: string) => {
      if (k.endsWith("-code-verifier")) return storage.setItem(k, v);
      transient.set(k, v);
    },
    removeItem: (k: string) => {
      if (k.endsWith("-code-verifier")) return storage.removeItem(k);
      transient.delete(k);
    },
    clear: () => transient.clear(),
  };
}
