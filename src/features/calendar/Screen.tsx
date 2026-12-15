import { AppScreen, AppHeader, EmptySection, AppButton } from "@/components";
import { Dates } from "@/components/Dates";
import { useLocalSearchParams } from "expo-router";
import { validDay } from "@/utils/dates";
export default function Calendar() {
  const { date } = useLocalSearchParams();
  return (
    <AppScreen>
      <AppHeader title="Calendar" />
      <Dates monthly selectedDate={validDay(date) ? date : undefined} />
      <EmptySection
        title="선택한 날의 일정"
        icon="calendar"
        message="등록된 일정이 없어요."
      />
      <AppButton label="일정 추가 · 준비 중" />
    </AppScreen>
  );
}
