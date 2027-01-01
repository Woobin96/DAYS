type Responses = Pick<typeof import("expo-notifications"),
  "addNotificationResponseReceivedListener" | "getLastNotificationResponse">;

// Observe the tap only. The authenticated notification handler owns the response,
// including validation, navigation and clearing it. Never copy its payload here.
export function observeLaunchTap(
  skip: () => void,
  responses: Responses = require("expo-notifications"),
) {
  let listener: { remove(): void } | undefined;
  try {
    listener = responses.addNotificationResponseReceivedListener(skip);
    if (responses.getLastNotificationResponse()) skip();
  } catch {
    // A missing native API must not block the normal cold start.
  }
  return () => listener?.remove();
}
