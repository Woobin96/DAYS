import * as Picker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { Platform } from "react-native";

export type Photo = { uri: string; bytes: ArrayBuffer };
export async function pickPhoto(maxSize = 1600): Promise<Photo | undefined> {
  if (
    Platform.OS !== "web" &&
    !(await Picker.requestMediaLibraryPermissionsAsync()).granted
  )
    throw Error("사진 접근을 허용하거나 배경색을 선택해 주세요.");
  const result = await Picker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: 1,
  });
  if (result.canceled) return;
  const asset = result.assets[0];
  const mime = asset.mimeType || asset.file?.type;
  if (
    !(mime
      ? /^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(mime)
      : /\.(jpe?g|png|webp|heic|heif)$/i.test(asset.fileName ?? asset.uri))
  )
    throw Error("JPG, PNG, WebP 또는 HEIC 사진을 선택해 주세요.");
  if (
    (asset.fileSize ?? asset.file?.size ?? 0) > 20 * 1024 * 1024 ||
    asset.width * asset.height > 60000000
  )
    throw Error("20MB 이하의 작은 사진을 선택해 주세요.");
  const ctx = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > maxSize)
    ctx.resize(
      asset.width >= asset.height ? { width: maxSize } : { height: maxSize },
    );
  const image = await ctx.renderAsync();
  const resized = await image.saveAsync({
    compress: 0.82,
    format: SaveFormat.JPEG,
    base64: true,
  });
  const raw = atob(resized.base64 ?? "");
  if (
    !raw.length ||
    raw.length > 5242880 ||
    raw.charCodeAt(0) !== 255 ||
    raw.charCodeAt(1) !== 216
  )
    throw Error("사진 변환에 실패했습니다. 더 작은 사진을 선택해 주세요.");
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return { uri: resized.uri, bytes: bytes.buffer };
}
