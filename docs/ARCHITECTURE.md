# 구조와 경계

## DAYS FRIENDS

계정 단위 CalendarProvider와 SettingsProvider 안에서 FriendsProvider가 설정과 일시 반응을 관리한다. 서비스 계층의 registry, state, preferences, sync와 remote가 고정 ID, 상태 판단, 검증, 충돌 해결 및 서버 접근을 분리한다. 현재 세션의 위젯 브리지는 친구 ID와 테마를 기존 일정 스냅샷과 독립적으로 갱신한다. [원본 재생성 및 동기화 정책](DAYS_FRIENDS.md)

루트의 SafeAreaProvider와 ThemeProvider가 폰트와 로컬 설정을 준비한다. 로딩 중 로고를 표시하며 폰트 실패 시 시스템 글꼴로 진행한다. SessionProvider의 세션 확인 후 Stack.Protected가 인증 화면과 탭을 전환한다. 미설정 개발 빌드에서는 별도 Preview를 허용한다. app/(tabs)/index.tsx가 /를 단독 소유한다.

화면은 features에서 구성하고 라우트 파일은 화면을 다시 내보낸다. 공통 UI는 components에 둔다. 설정은 brand.json과 package.json의 버전을 app.config.ts가 읽는다. AsyncStorage에는 테마와 계정별 캘린더·디데이 보기 설정을 기록한다. 세션은 storage/session.ts가 네이티브 SecureStore와 Web localStorage로 분리한다. /auth/callback과 /auth/recovery는 전용 인증 경로다. [인증 설계](AUTH_ARCHITECTURE.md)

## Phase 02 Today

features/today의 useTodayDashboard가 사용자별 DashboardReader를 읽는다. services/dashboard.ts가 날짜별 일정, 대표 디데이와 다음 7일 조회 규칙을 제공한다. 실제 일정과 디데이는 원본 저장소에서 읽으며 Preview 예시는 개발 빌드에서만 제공한다. 로그인 프로필은 기존 사용자 객체를 재사용한다. 각 영역은 독립적으로 로딩과 실패를 처리한다. 날짜 이동 시 같은 주의 일정은 재사용하며 다가오는 일정은 실제 오늘을 기준으로 한다. [상세 규칙](TODAY_SPEC.md)

Calendar는 /calendar?date=YYYY-MM-DD를 검증하고 선택된 월과 날짜를 표시한다. 일정과 디데이 등록 및 상세는 보호 탭 내부 모달로 표시한다. 공통 조회 규칙은 알림과 위젯에서도 재사용할 수 있도록 UI 의존성 없이 유지한다.

## 후속 데이터 흐름

화면 → 기능별 유스케이스 → 계정 단위 저장소 → SQLite 또는 Supabase/PostgreSQL 어댑터 순으로 연결할 계획이다. CalendarSource가 개인·Google·공유 원본을 구분한다. CalendarEvent, DDay, Task는 revision을 가지며 Reminder는 대상과 오프셋을 참조한다. UserPreferences, NotificationSettings, WidgetConfiguration은 서로 다른 수명과 공개 범위를 갖는다. src/types/domain.ts에서 모델을 확인한다.

시각은 UTC와 IANA 시간대, 종일·기념일은 현지 달력 날짜로 구분한다. 종일 종료일은 배타적으로 해석한다. 날짜 경계, 윤년 및 포함 계산 규칙은 향후 공통 도메인에서 한 번 정의하고 화면·알림·SnapshotBuilder가 재사용한다. 저장 확정 후에만 변경 이벤트를 발행한다. [알림](NOTIFICATION_ARCHITECTURE.md)과 [위젯](WIDGET_ARCHITECTURE.md)은 src/services/contracts.ts의 계약으로 분리했다.

## 링크 설계

|대상|예정 경로|
|---|---|
|Today|/|
|날짜별 월간 화면|/calendar?date=YYYY-MM-DD|
|일정 상세·등록|/event/{id}, /event/new|
|디데이 상세·등록|/dday/{id}, /dday/new|
|할 일 상세|/task/{id}|

앱 스킴 days와 허용된 웹 호스트에서 들어온 링크, 푸시 응답, 위젯 탭을 단일 Destination으로 정규화한다. 고정 경로 new를 ID보다 먼저 판별하고 날짜, ID, 허용 경로를 검증한다. 세션 복원 전에는 목적지 하나만 임시 보관한다. 인증 후 계정과 리소스 접근 권한을 다시 확인하고 중복 클릭을 제거한다. 접근 불가·삭제 대상은 Today로 복귀한다. 계정 변경 시 보류 링크를 폐기한다. 상세·등록 경로와 실제 핸들러는 후속 범위다.

## Phase 03~04 데이터 연결

계정 ID를 key로 가진 CalendarProvider 내부에 DayProvider를 둔다. 로그아웃이나 계정 전환 시 두 저장소가 함께 해제된다. Calendar의 일정 RPC와 dday_items 쿼리는 독립적이다. Week, Today 대표와 날짜별 Calendar 표시는 동일한 디데이 원본과 계산 정책을 읽는다. 업로드 및 정리, CRUD, 사용자 정렬은 services/dday에 모았다. [Calendar](CALENDAR_SPEC.md) · [D-Day](DDAY_SPEC.md)

## Phase 05 · Task

기존 계정별 탭 범위 아래 TaskProvider가 Task·Today·Calendar에 같은 조회 및 변경 통로를 제공한다. services/task/model.ts는 원본과 회차 및 쓰기 계약, logic.ts는 날짜 전개·정렬·검증·진행률, repository.ts는 Supabase 호출과 개발 Preview 분리를 담당한다. features/task의 화면, 행, 상세·편집 및 목록 관리 UI가 이 계약을 사용한다.

페이지 요청은 범위·검색어·커서에 따라 계정 내부에서 재사용한다. 저장 성공 시 변경을 구독한 화면을 갱신하고 다시 조회한다. 로그아웃 시 계정 범위와 초안을 폐기한다. 알림 변경 콜백과 위젯용 변환은 [Task 설계](TASK_SPEC.md)를 따른다. [저장 및 접근 정책](TASK_DATA_MODEL.md)

## Phase 06 · MY

기존 계정별 CalendarProvider 안에서 SettingsProvider가 기기 설정을 복원하고 탭에 전달한다. features/account는 MY와 상세 화면, services/account는 문서·내보내기·프로필 저장과 탈퇴 요청, storage/account.ts는 기기 저장과 정리를 담당한다. 관리자 작업은 supabase/functions/delete-account에 격리한다. [동의·보안·삭제 경계](MY_PRIVACY.md) · [배포 및 검증](MY_SETUP.md)

## Phase 07

[Google Calendar 설계](GOOGLE_CALENDAR.md)에 따라 로그인과 별도 OAuth를 사용한다. GoogleProvider가 사용자별로 조회를 조정하고 Calendar와 Today는 같은 발생일을 사용한다. Google 요청과 계정 정리는 인증된 서버 함수에서만 수행한다. [배포 안내](GOOGLE_CALENDAR_SETUP.md)에서 DB와 서버 의존성을 확인한다.

## Phase 09-01 · 홈 화면 위젯

[Android 위젯 구조](WIDGET_ARCHITECTURE.md)와 [재생성 및 빌드](NATIVE_BUILD_GUIDE.md)를 따른다. Expo Config Plugin이 Kotlin AppWidgetProvider와 RemoteViews 리소스를 Android에 생성한다. 이번에는 런처에서 날짜를 표시하고 인증이 보호하는 앱 루트만 연다. 향후 계정별 스냅샷 브리지는 기존 데이터와 표시 규칙을 재사용한다.
