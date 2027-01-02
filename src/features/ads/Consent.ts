import type { AdsSDK } from "./sdk";
import { once } from "./policy.ts";

export function initializer(loadSDK: () => AdsSDK) {
  return once(async () => {
    const sdk = loadSDK();
    const mobile = sdk.default();
    await mobile.setRequestConfiguration({
      maxAdContentRating: sdk.MaxAdContentRating.PG,
    });
    const adapters = await mobile.initialize();
    if (
      !adapters.some(
        (adapter) =>
          adapter.state ===
          sdk.InitializationState.AdapterInitializationStateReady,
      )
    )
      throw Object.assign(new Error("SDK unavailable"), {
        code: "no-ready-adapter",
      });
    return sdk;
  });
}

export async function updateConsent(
  consent: AdsSDK["AdsConsent"],
  change: boolean,
  active: () => boolean,
) {
  if (change) {
    await consent.showPrivacyOptionsForm();
  } else {
    await consent.requestInfoUpdate();
    if (!active()) return;
    await consent.loadAndShowConsentFormIfRequired();
  }
  return consent.getConsentInfo();
}
