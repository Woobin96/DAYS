import { checkOwner } from "./repository";
import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import type { Format } from "./export";
export async function saveFile(text: string, format: Format, owner: string) {
  const mimeType = format === "json" ? "application/json" : "text/csv";
  const name = "DAYS-" + Date.now() + "." + format;
  if (Platform.OS === "android") {
    const storage = FileSystem.StorageAccessFramework;
    const dir = await storage.requestDirectoryPermissionsAsync();
    if (!dir.granted) return false;
    await checkOwner(owner);
    const file = await storage.createFileAsync(
      dir.directoryUri,
      name,
      mimeType,
    );
    await FileSystem.writeAsStringAsync(file, text);
    return true;
  }
  if (!FileSystem.cacheDirectory || !(await Sharing.isAvailableAsync()))
    throw Error("share");
  const file = FileSystem.cacheDirectory + name;
  try {
    await FileSystem.writeAsStringAsync(file, text);
    await Sharing.shareAsync(file, { mimeType, dialogTitle: "내 데이터 저장" });
    return true;
  } finally {
    await FileSystem.deleteAsync(file, { idempotent: true });
  }
}
