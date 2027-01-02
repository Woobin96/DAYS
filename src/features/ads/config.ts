import { adSettings } from "./policy";

export const settings = adSettings({
  app: process.env.EXPO_PUBLIC_ADMOB_ANDROID_APP_ID,
  home: process.env.EXPO_PUBLIC_ADMOB_HOME_BANNER_ID,
  dday: process.env.EXPO_PUBLIC_ADMOB_DDAY_BANNER_ID,
  my: process.env.EXPO_PUBLIC_ADMOB_MY_NATIVE_ID,
  enabled: process.env.EXPO_PUBLIC_ADMOB_ENABLED,
  testMode: process.env.EXPO_PUBLIC_ADMOB_TEST_MODE,
});
export const requestOptions = { requestNonPersonalizedAdsOnly: true };
