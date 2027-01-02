import { useEffect, useState } from "react";
import { Image, View } from "react-native";
import type { NativeAd } from "react-native-google-mobile-ads";
import { AppText } from "@/components";
import { useTheme } from "@/theme";
import { radius } from "@/theme/tokens";
import { requestOptions } from "./config";
import { useSlot, type Slot } from "./Provider";
import { ownNative } from "./resource";

export function MyNative() {
  const slot = useSlot("my");
  return slot && <Creative {...slot} />;
}

function Creative({ sdk, unitId, record }: Slot) {
  const [ad, show] = useState<NativeAd>();
  const { colors } = useTheme();
  const {
    NativeAdView,
    NativeMediaView,
    NativeAsset,
    NativeAssetType: asset,
  } = sdk;
  useEffect(() => {
    return ownNative(
      sdk.NativeAd.createForAdRequest(unitId, {
        ...requestOptions,
        adChoicesPlacement: sdk.NativeAdChoicesPlacement.TOP_RIGHT,
        startVideoMuted: true,
      }),
      show,
      record,
    );
  }, [sdk, unitId, record]);
  if (!ad?.mediaContent) return null;
  return (
    <View
      style={{
        width: "100%",
        maxWidth: 560,
        alignSelf: "center",
        marginTop: 16,
        borderTopWidth: 1,
        borderColor: colors.border,
        paddingTop: 16,
      }}
    >
      <NativeAdView nativeAd={ad}>
        <View style={{ gap: 12, paddingBottom: 16 }}>
          <View
            style={{
              minHeight: 32,
              paddingRight: 64,
              alignItems: "flex-start",
            }}
          >
            <AppText
              variant="label"
              style={{
                borderWidth: 1,
                borderColor: colors.muted,
                color: colors.textSecondary,
                borderRadius: 4,
                paddingHorizontal: 6,
                paddingVertical: 2,
              }}
            >
              광고
            </AppText>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            {!!ad.icon?.url && (
              <NativeAsset assetType={asset.ICON}>
                <Image
                  source={{ uri: ad.icon.url }}
                  resizeMode="contain"
                  style={{ width: 48, height: 48 }}
                />
              </NativeAsset>
            )}
            <View style={{ flex: 1, gap: 4 }}>
              <NativeAsset assetType={asset.HEADLINE}>
                <AppText variant="h3">{ad.headline}</AppText>
              </NativeAsset>
              {!!ad.advertiser && (
                <NativeAsset assetType={asset.ADVERTISER}>
                  <AppText
                    variant="caption"
                    style={{ color: colors.textSecondary }}
                  >
                    {ad.advertiser}
                  </AppText>
                </NativeAsset>
              )}
            </View>
          </View>
          <NativeMediaView
            resizeMode="contain"
            style={{
              width: "100%",
              minHeight: 120,
              aspectRatio: ad.mediaContent.aspectRatio || 16 / 9,
            }}
          />
          {!!ad.body && (
            <NativeAsset assetType={asset.BODY}>
              <AppText style={{ color: colors.textSecondary }}>
                {ad.body}
              </AppText>
            </NativeAsset>
          )}
          {!!ad.store && (
            <NativeAsset assetType={asset.STORE}>
              <AppText variant="caption">{ad.store}</AppText>
            </NativeAsset>
          )}
          {!!ad.price && (
            <NativeAsset assetType={asset.PRICE}>
              <AppText variant="caption">{ad.price}</AppText>
            </NativeAsset>
          )}
          <NativeAsset assetType={asset.CALL_TO_ACTION}>
            <AppText
              variant="large"
              style={{
                alignSelf: "flex-start",
                minHeight: 48,
                textAlignVertical: "center",
                paddingVertical: 12,
                paddingHorizontal: 20,
                backgroundColor: colors.secondary,
                color: colors.primary,
                borderRadius: radius.medium,
              }}
            >
              {ad.callToAction}
            </AppText>
          </NativeAsset>
        </View>
      </NativeAdView>
    </View>
  );
}
