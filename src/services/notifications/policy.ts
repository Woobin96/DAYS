export function shouldAsk(
  platform: string,
  version: number,
  status: string,
  canAsk: boolean,
  asked: boolean,
  androidAsked?: boolean,
) {
  return (
    (platform === "ios" || (platform === "android" && version >= 33)) &&
    (status === "undetermined" ||
      (platform === "android" &&
        status === "denied" &&
        androidAsked === false)) &&
    canAsk &&
    !asked
  );
}
export function delivery(enabled: boolean, status: string, local: boolean) {
  if (!enabled || (status !== "granted" && status !== "limited")) return "off";
  return local ? "local" : "push";
}
