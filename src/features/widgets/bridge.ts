import { NativeModules, Platform } from "react-native";
type Bridge = {
  routine?(owner: string, json: string): void;
  together?(owner: string, json: string): void;
  valid(tag: string): boolean;
  account(id: string): void;
  friend?(owner: string, id: string, mode: string): void;
  publish(id: string, json: string): void;
  failed(id: string): void;
};
export const widgets: Bridge | undefined =
  Platform.OS === "android" ? NativeModules.DaysWidgets : undefined;
