import { Image } from "react-native";

export function BrandMark({
  size,
  light = false,
}: {
  size: number;
  light?: boolean;
}) {
  return (
    <Image
      accessible={false}
      source={
        light
          ? require("../../assets/brand/days-light.png")
          : require("../../assets/brand/days-dark.png")
      }
      style={{ width: size, height: size }}
    />
  );
}
