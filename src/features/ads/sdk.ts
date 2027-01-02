export type AdsSDK = typeof import("react-native-google-mobile-ads");

// Metro resolves sdk.android.ts only for Android.
export const supported = false;
export function loadSDK(): AdsSDK {
  throw new Error("unsupported");
}
