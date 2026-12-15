import { AppScreen, AppHeader, EmptySection, AppButton } from "@/components";
import { Featured } from "./Featured";
export default function Dday() {
  return (
    <AppScreen>
      <AppHeader title="D-Day" />
      <Featured />
      <EmptySection
        title="디데이 목록"
        icon="heart"
        message="등록된 디데이가 없어요."
      />
      <AppButton label="디데이 추가 · 준비 중" />
    </AppScreen>
  );
}
