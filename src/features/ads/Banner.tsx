import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { AppText } from "@/components";
import { useTheme } from "@/theme";
import { requestOptions } from "./config";
import { errorCode } from "./policy";
import { useSlot, type Slot } from "./Provider";

// Reserve the maximum creative height before mounting the native view. A late
// success cannot push the next D-Day row under the user's finger.
function Inline({ slot, fail }: { slot: Slot; fail: (code: string) => void }) {
  const { colors } = useTheme();
  const { BannerAd, BannerAdSize } = slot.sdk;
  const [width, measure] = useState(0);
  const [stable, resize] = useState(0);
  const [loaded, display] = useState(false);
  useEffect(() => {
    display(false);
    const timer = setTimeout(() => resize(width), 300);
    return () => clearTimeout(timer);
  }, [width]);
  useEffect(() => {
    if (loaded) return;
    const timer = setTimeout(() => fail("timeout"), 15000);
    return () => clearTimeout(timer);
  }, [loaded, fail, width]);
  return (
    <View
      onLayout={(e) => measure(Math.floor(e.nativeEvent.layout.width))}
      style={{
        paddingVertical: 16,
        gap: 8,
        borderTopWidth: 1,
        borderColor: colors.border,
      }}
    >
      <AppText variant="caption" style={{ color: colors.muted }}>
        광고
      </AppText>
      <View
        style={{
          alignItems: "center",
          justifyContent: "center",
          minHeight: 100,
        }}
      >
        {stable > 0 && stable === width && (
          <BannerAd
            key={stable}
            unitId={slot.unitId}
            size={BannerAdSize.INLINE_ADAPTIVE_BANNER}
            width={stable}
            maxHeight={100}
            requestOptions={requestOptions}
            onAdLoaded={() => {
              display(true);
              slot.record();
            }}
            onAdFailedToLoad={(e) => fail(errorCode(e))}
          />
        )}
      </View>
    </View>
  );
}

export function useBanner(placement: "home" | "dday", visible = true) {
  const slot = useSlot(placement, visible);
  const [failed, setFailed] = useState(false);
  const record = slot?.record;
  const fail = useCallback(
    (code: string) => {
      setFailed(true);
      record?.(code);
    },
    [record],
  );
  useEffect(() => {
    if (!record) setFailed(false);
  }, [record]);
  return slot && !failed ? <Inline slot={slot} fail={fail} /> : null;
}
