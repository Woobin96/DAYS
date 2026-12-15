import { AppScreen, AppHeader, EmptySection } from "@/components";
import { Dates } from "@/components/Dates";
import { Featured } from "../dday/Featured";
import brand from "@/constants/brand.json";
import { useTheme } from "@/theme";
import Feather from "@expo/vector-icons/Feather";
export default function Today() {
  const { colors } = useTheme();
  return (
    <AppScreen>
      <AppHeader
        title={brand.name}
        right={
          <Feather
            name="user"
            accessibilityLabel="미리보기 프로필"
            size={22}
            color={colors.muted}
            style={{
              backgroundColor: colors.surface,
              padding: 12,
              borderRadius: 24,
            }}
          />
        }
      />
      <Dates />
      <Featured />
      <EmptySection
        title="오늘의 일정"
        icon="calendar"
        message="오늘은 등록된 일정이 없어요."
      />
      <EmptySection
        title="오늘의 할 일"
        icon="check-square"
        message="오늘은 등록된 할 일이 없어요."
      />
    </AppScreen>
  );
}
