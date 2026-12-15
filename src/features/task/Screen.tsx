import { AppScreen, AppHeader, EmptySection, AppButton } from "@/components";
export default function Task() {
  return (
    <AppScreen>
      <AppHeader title="Task" />
      <EmptySection
        title="오늘의 할 일"
        icon="sun"
        message="오늘은 할 일이 없어요."
      />
      <EmptySection
        title="예정된 할 일"
        icon="clock"
        message="예정된 할 일이 없어요."
      />
      <EmptySection
        title="완료된 할 일"
        icon="check-circle"
        message="완료된 할 일이 없어요."
      />
      <AppButton label="할 일 추가 · 준비 중" />
    </AppScreen>
  );
}
