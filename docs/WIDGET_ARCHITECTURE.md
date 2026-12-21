# DAYS Android 홈 화면 위젯

0.1.5의 공통 스냅샷과 Android 위젯 5종은 [Phase 09-02~07 통합 구현](WIDGET_INTEGRATION.md)을 따른다. 아래 내용은 0.1.4 기반과 당시 후속 설계 기록이다.

## Phase 09-01 · 날짜 위젯

전용 브랜치는 `feature/phase09-home-widget`이다. 기존 0.1.3의 Phase 08까지 포함한 main에서 시작했다. 이 단계에서 런처에 등록하는 항목은 **DAYS · 오늘 날짜** 하나다. 권장 크기는 2×2다. 서울 기준 월·일과 기기 언어의 요일을 표시하고 탭하면 기존 앱 진입 경로를 연다. 계정이나 일정과 무관한 표시라 로그인 전에도 사용할 수 있다. 실제 일정이 들어가는 Today 위젯은 09-04의 범위다.

### 구조와 기술 선택

|항목|확인 결과와 결정|
|---|---|
|기준 환경|Expo 58.1.4, React Native 0.88.2, Expo Router 58, Kotlin 2.2.10, AGP 9.2.1, Gradle 9.4.1. Android min 24, target 36, compile 37. 기존 EAS preview APK와 FCM 설정 유지|
|[Glance](https://developer.android.com/develop/ui/compose/glance)|Kotlin으로 구성 요소를 선언하기 좋다. Compose 런타임과 Glance 라이브러리 버전 관리가 추가되고 최종 표시는 RemoteViews의 제약을 받는다. 향후 복잡한 화면이 필요할 때 재평가한다.|
|[RemoteViews](https://developer.android.com/develop/ui/views/appwidgets)|이 단계에서 채택했다. 표준 XML, AppWidgetProvider, [TextClock](https://developer.android.com/reference/android/widget/TextClock)만 사용한다. Expo SDK 및 앱의 런타임 의존성이 그대로 유지된다.|
|Expo 연동|[Config Plugin](https://docs.expo.dev/config-plugins/plugins/)으로 기존 관리형 프로젝트에 Android 파일을 생성한다. Expo Go에는 이 수신기가 포함되지 않는다. iOS와 Web에 위젯이나 별도 권한을 추가하지 않는다.|

1. `app.config.ts`가 `plugins/days-widget/withDaysWidget.js`를 호출한다. `withAndroidManifest`는 지정한 수신기만 교체한다. 동일한 이름의 항목을 누적하거나 다른 알림 수신기를 지우지 않는다.
2. `withDangerousMod`는 패키지와 스킴을 Kotlin 템플릿에 넣고 `android/app/src/main/java/<패키지>/widget`에 생성한다. `res`의 전용 XML과 브랜드 시간대 리소스를 앱에 복사한다. 원본은 모두 플러그인 안에 있다. 생성된 android 폴더는 커밋하지 않는다.
3. `DaysDateWidget`은 Android가 호출하는 Kotlin 수신기다. 추가·갱신·크기 변경 시 해당 appWidgetId에 RemoteViews를 전달한다. 런처의 TextClock이 12/24시간 설정 모두 같은 날짜 형식을 사용한다. 시스템 밝기별 리소스는 기존 디자인 토큰의 surface, primary, text, muted에 대응한다. 앱에서 선택한 테마는 아직 전달하지 않는다.
4. 수신기는 외부 앱에 공개하지 않는다. 탭은 인스턴스별 불변 PendingIntent로 앱의 MainActivity에 `days:///`만 전달한다. 임의 URI나 사용자 ID를 받지 않는다. `app/_layout.tsx`의 세션 보호가 유지된다. 로그인 또는 복구가 필요하면 기존 진입 흐름을 따른다.
5. 주기적 방송은 0으로 두며 서버 호출, 예약, 새 권한이나 인스턴스 저장이 없다. 프로세스가 없어도 런처가 표시할 수 있는 구조다. 기기 강제 중지, 런처 재시작과 절전 상태에서 즉시 갱신을 보장하지 않는다. 서울 기준을 고정하므로 기기 시간대 변경이 날짜 기준을 바꾸지 않는다.

## Phase 09-02 설계 · 아직 미구현

현재 Kotlin 수신기는 Expo Native Module과 독립적이다. 다음 단계에서 로컬 Expo 모듈과 React Native 사이에 버전이 있는 스냅샷 전달 경계를 만든다. 별도 사용자 데이터 조회 API나 Supabase 테이블은 계획하지 않는다.

- `src/features/auth/Session.tsx`의 인증 세션과 계정 변경 흐름을 따른다. Preview는 공유하지 않는다. `CalendarProvider` 내부의 GoogleProvider, SettingsProvider, DayProvider, TaskProvider의 계정별 상태가 준비된 후에만 발행한다. 기존 NoticeHost의 기기 토큰이나 알림 예약을 공유하지 않는다.
- Today는 `useTodayDashboard`와 같은 기간 조회, 연결 사본 제외, 현지 날짜 규칙을 사용한다. `events`, `google_calendar_events`, `google_calendar_event_links`, `google_dday_links`의 매핑을 재사용한다. 읽기 권한과 선택 범위를 앱이 확인한다. Google 토큰 저장소를 읽지 않는다.
- `dday_items`는 `services/dday/calculate.ts`의 계산과 widgetEntry를 사용한다. `task_items`와 `task_occurrences`는 `services/task/logic.ts`의 widgetTask와 기존 발생일 규칙을 사용한다. 대표·고정·윤년과 반복 완료 상태를 별도 계산하지 않는다.
- `src/services/contracts.ts`의 WidgetService, SnapshotBuilder, WidgetSnapshot은 기존 TypeScript 계약이다. 구현 시 Widget Data Service → Native Bridge → Android 앱 전용 저장소 → 수신기 순으로 표시값만 전달한다. iOS는 같은 계약으로 추후 App Groups와 WidgetKit을 사용한다.

|기존 스냅샷 필드|검증 및 수명|
|---|---|
|schema, generation|지원 스키마 1과 현재 계정 세대만 허용한다. 세대가 지난 비동기 결과는 쓰기 전에 버린다.|
|validUntil, zone|만료 시각과 IANA 시간대를 검증한다. 만료·손상 시 개인정보를 표시하지 않는다.|
|entries|localDate, displayValue, 검증한 내부 target을 저장한다. label은 기본 숨김이며 사용자가 허용한 경우만 포함한다.|
|인스턴스 설정|WidgetConfiguration과 appWidgetId를 분리해 관리한다. 향후 다섯 종류와 옵션을 반영할 때 스키마 변경 여부를 결정한다.|

### 보안과 갱신 계획

- 계정별로 백업에서 제외된 앱 전용 파일을 원자적으로 교체한다. 원본 레코드, 사진, 사용자 이메일, 토큰, OAuth 비밀값과 알림 본문은 공유하지 않는다. 로그아웃·계정 변경·탈퇴 시 세대를 먼저 바꾸고 대기 작업과 캐시, 설정을 지운 뒤 빈 화면을 다시 발행한다.
- 앱 실행, 로그인, 저장 확정, 삭제, 완료, Google 동기화, 연결 해제, 설정 변경과 네트워크 복귀 이벤트를 합친다. 일자·시간대·재부팅 시 사전 계산된 값과 만료 여부를 먼저 확인한다. 필요할 때만 WorkManager를 검토한다. 네트워크 실패나 권한 만료를 성공으로 처리하지 않는다.
- 액션은 기존 인증과 소유권 검사 후에만 실행한다. 직접 변경을 안전하게 처리할 수 없으면 앱에서 확인한다. 삭제된 대상은 기본 화면으로 보낸다. 플랫폼별 갱신 예산 때문에 정확한 자정 또는 실시간 갱신은 보장하지 않는다.

[빌드와 실기기 검증](NATIVE_BUILD_GUIDE.md) · [검증 기록](QA_CHECKLIST.md) · [단계별 범위](DEVELOPMENT_PLAN.md)
