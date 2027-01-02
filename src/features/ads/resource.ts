import type { NativeAd } from "react-native-google-mobile-ads";
import { errorCode } from "./policy.ts";

// A load can resolve after blur, a privacy change, or account teardown.
export function ownNative(
  request: Promise<NativeAd>,
  show: (ad: NativeAd) => void,
  record: (failure?: string) => void,
) {
  let active = true;
  let owned: NativeAd | undefined;
  const timer = setTimeout(() => {
    active = false;
    record("timeout");
  }, 15000);
  void request.then(
    (result) => {
      clearTimeout(timer);
      if (
        !active ||
        !result.headline ||
        !result.callToAction ||
        !result.mediaContent
      ) {
        result.destroy();
        if (active) record("missing-asset");
        return;
      }
      owned = result;
      show(result);
      record();
    },
    (error) => {
      clearTimeout(timer);
      if (active) record(errorCode(error));
    },
  );
  return () => {
    clearTimeout(timer);
    active = false;
    owned?.destroy();
    owned = undefined;
  };
}
