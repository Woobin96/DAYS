import { Platform } from "react-native";
import { Group, Item } from "../account/Parts";
import { settings } from "./config";
import { useAds } from "./Provider";
import { supported } from "./sdk";

export function Diagnostics() {
  const ads = useAds();
  const yes = (value: boolean) => (value ? "예" : "아니요");
  const configured = settings.configured;
  return (
    <Group title="Google AdMob">
      <Item label="광고 기능" value={yes(settings.enabled)} />
      <Item
        label="플랫폼"
        value={Platform.OS + (supported ? "" : " · 미지원")}
      />
      <Item label="SDK 초기화" value={ads.status} />
      <Item
        label="테스트 광고"
        value={settings.forced ? "강제 적용" : "사용"}
      />
      <Item label="App ID 설정" value={yes(configured.app)} />
      <Item label="HOME 배너 ID 설정" value={yes(configured.home)} />
      <Item label="D-Day 배너 ID 설정" value={yes(configured.dday)} />
      <Item label="MY 네이티브 ID 설정" value={yes(configured.my)} />
      <Item
        label="UMP 상태"
        value={ads.consent === "done" ? ads.info?.status : ads.consent}
      />
      <Item label="UMP 요청 허용" value={yes(!!ads.info?.canRequestAds)} />
      <Item label="광고 요청 가능" value={yes(ads.canRequest)} />
      <Item label="최근 로드" value={ads.last ?? "없음"} />
      <Item label="최근 오류 코드" value={ads.code ?? "없음"} />
      <Item
        label="광고 제거 권한"
        value={
          ads.rights === "checking"
            ? "확인 중"
            : ads.rights === "free"
              ? "무료"
              : ads.mock
                ? "모의 제거"
                : "제거됨"
        }
      />
      <Item
        label="광고 제거 모의 검증"
        selected={ads.mock}
        toggle={ads.simulate}
      />
      {ads.canRequest && (
        <Item label="Ad Inspector" onPress={() => void ads.inspect()} />
      )}
    </Group>
  );
}
