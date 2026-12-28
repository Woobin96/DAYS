# DAYS · 데이즈

나의 모든 순간을 기록하다.

## 개발 브랜치 · 0.1.7 알림 V2

처음 실행할 때 기기 권한을 확인하고 새 일정은 MY의 알림 시간을 따릅니다. 실제 일정 제목 노출은 MY → 알림 설정 → 알림 내용 숨기기에서 조절합니다. [V2 적용 순서, SQL과 테스트 기록](docs/notification-v2/README.md)을 확인하세요. 아래 0.1.6 공개 APK는 이전 버전입니다.

## 개발 브랜치 · DAYS FRIENDS 출석 수집

처음 고른 기본 친구 한 명과 시작합니다. 한국 시간으로 누적 출석 7일마다 아직 만나지 못한 기본 친구 한 명이 찾아옵니다. 56일에 기본 9종을 모두 모을 수 있고 히든 친구는 이전과 같이 할 일 완료 10·30·50회에 만납니다.

[적용 순서와 SQL, 화면, QA 기록](docs/attendance/README.md)을 먼저 확인하세요. 아래에 공개된 0.1.6 GNB APK에는 출석 기능이 포함되지 않습니다.

## 0.1.6 · 플로팅 탭 바

**[Android ARM64 APK 다운로드](https://github.com/Woobin96/DAYS/releases/download/v0.1.6-gnb/DAYS-0.1.6-arm64.apk)** · [테스트 릴리스와 SHA-256](https://github.com/Woobin96/DAYS/releases/tag/v0.1.6-gnb)

GitHub 배포본 0.1.5와 동일한 서명으로 빌드했습니다. 실기기 설치는 미검증입니다. 과거 EAS 0.1.1과는 서명이 다르므로 설치 충돌 시 앱을 삭제하거나 데이터를 초기화하지 마세요.

Today, Calendar, D-Day, Task, MY를 화면 아래에 떠 있는 캡슐에서 전환합니다. [라이트·다크 화면과 기기별 확인 방법](docs/FLOATING_GNB.md)을 참고하세요.

## DAYS FRIENDS · 하루를 함께하는 작은 친구

기본 친구 9종과 할 일을 10·30·50회 완료하면 만나는 히든 친구 3종이 있습니다. MY → DAYS FRIENDS에서 수집 현황, 이름, 애니메이션과 위젯 표시를 관리합니다. 기존 친구 설정 SQL을 수동 적용했다면 [신규 SQL 적용 전후 확인 절차](docs/SECRET_FRIENDS.md)를 먼저 확인하세요. [에셋과 동기화 정책](docs/DAYS_FRIENDS.md) · [검증 기록](docs/QA_CHECKLIST.md#days-friends)

0.1.6에는 [위젯 6종 디자인 개선](docs/WIDGET_UI_QA.md)과 [월간 위젯의 일요일 시작, 연속 일정 바, 날짜별 전체 일정 열기](docs/MONTH_WIDGET.md)가 포함됩니다. 캐릭터 기능을 처음 배포하는 환경에서는 [기존 서버 설정](docs/SECRET_FRIENDS.md)을 확인하세요.

## Android 홈 화면 위젯 5종 · 0.1.5

[Android ARM64 위젯 통합 APK 다운로드](https://github.com/Woobin96/DAYS/releases/download/v0.1.5-phase09/DAYS-0.1.5-phase09-arm64.apk) · [사용 방법과 기기 QA](docs/WIDGET_INTEGRATION.md)

기존 GitHub APK 위에 업데이트한 뒤 로그인하세요. 홈 화면을 길게 눌러 DAYS의 디데이, 오늘의 일정, 오늘의 할 일, 월간 캘린더, Overview를 추가할 수 있습니다. 할 일 완료는 위젯에서 연 상세 화면에서 처리합니다.

## Phase 09-01 · Android 홈 화면 위젯

**[0.1.4 ARM64 위젯 테스트 APK](https://github.com/Woobin96/DAYS/releases/download/v0.1.4-phase09-01/DAYS-0.1.4-phase09-01-arm64.apk)** · [릴리스 정보와 SHA-256](https://github.com/Woobin96/DAYS/releases/tag/v0.1.4-phase09-01)

GitHub 0.1.3 설치본에서 업데이트한 뒤 DAYS를 한 번 실행하세요. 홈 화면을 길게 눌러 위젯 목록에서 **DAYS · 오늘 날짜**를 추가하면 서울 기준 날짜와 요일을 확인할 수 있습니다. 탭하면 앱을 엽니다. 이 버전은 Android 런처에서 직접 확인하기 위한 사전 배포본입니다.

현재 범위는 Kotlin 위젯 기반과 Expo 연동입니다. 개인 데이터 연결과 디데이·일정·할 일·월간 달력·Overview 위젯은 후속 단계입니다. Expo Go에서는 추가할 수 없습니다.

[위젯 설계](docs/WIDGET_ARCHITECTURE.md) · [빌드와 실기기 확인](docs/NATIVE_BUILD_GUIDE.md) · [검증 기록](docs/QA_CHECKLIST.md)

## 기존 Android 설치본 · Phase 08

**[DAYS 0.1.3 APK 다운로드](https://github.com/Woobin96/DAYS/releases/download/v0.1.3-phase08/DAYS-0.1.3-phase08-arm64.apk)** · [릴리스 정보와 SHA-256](https://github.com/Woobin96/DAYS/releases/tag/v0.1.3-phase08)

Android 7.0 이상 ARM64용입니다. 이 저장소의 0.1.1 및 0.1.2 APK 위에 업데이트할 수 있습니다. 별도 EAS 빌드는 서명 키가 달라 덮어쓸 수 없습니다. EAS로 설치했다면 같은 EAS 프로젝트에서 빌드한 업데이트를 사용하세요.

MY → 앱 버전에서 0.1.3을 확인하세요. 디데이를 삭제하면 연결된 Google 일정도 삭제됐는지 확인합니다. 대기 안내가 남으면 D-Day 탭에서 **Google 동기화 다시 시도**를 누르세요.

MY → 알림 설정 → 전체 알림을 켜고 기기 권한을 허용하세요. **기기 테스트 알림**으로 알림창을 확인합니다. **이 기기에서 서버 푸시 사용**을 켜면 서버 푸시 테스트도 가능합니다. 접수와 실제 수신은 구분됩니다.

[Phase 08 소스](https://github.com/Woobin96/DAYS/tree/phase08-notifications) · [알림 설정과 검증 방법](https://github.com/Woobin96/DAYS/blob/phase08-notifications/docs/NOTIFICATION_SETUP.md)

## D-Day → Google Calendar

[추가 SQL과 배포 방법](docs/GOOGLE_CALENDAR_SETUP.md#dday-sync)을 적용한 뒤 MY에서 쓰기 가능한 Google 캘린더를 선택합니다. 이전 디데이는 수정 화면에서 저장하면 연결됩니다.

## Phase 08 · 알림 및 리마인더

[설치·배포·실기기 검증](docs/NOTIFICATION_SETUP.md) · [예약과 중복 방지](docs/NOTIFICATION_ARCHITECTURE.md)

Today의 종 아이콘에서 알림을 확인하고 MY → 알림 설정에서 사용을 시작합니다. 웹은 앱 내 알림만 지원합니다. 운영 서버의 설정과 테스트 경로를 배포했습니다. 실제 기기 수신은 별도 확인이 필요합니다.

개인 일정, 디데이, 할 일, Google Calendar를 한곳에서 관리하기 위한 한국어 앱입니다. Phase 00의 화면과 테마, Phase 01 인증에 Phase 02 Today, Phase 03 일정 저장, Phase 04 디데이, Phase 05 할 일, Phase 06 MY와 Phase 07 Google Calendar를 연결했습니다. 실제 서비스 적용과 실계정 검증은 남아 있습니다.

## Phase 07 적용

[Google Calendar 설정과 신규 SQL 확인](docs/GOOGLE_CALENDAR_SETUP.md) → [동기화 설계와 제한](docs/GOOGLE_CALENDAR.md) → [검증 기록](docs/QA_CHECKLIST.md)

기존 로그인과 별도인 Calendar 전용 Google Cloud 프로젝트를 사용합니다. Phase 06까지 적용된 DB는 확인 후 202612160004_google_calendar.sql만 한 번 적용하고 두 신규 함수와 변경된 delete-account를 배포합니다. 서버 비밀 값을 앱에 넣지 마세요. expo-network 추가로 설치 앱을 다시 빌드해야 합니다.

## 설치와 실행

Node.js 24 LTS와 npm 11을 권장합니다. [Supabase·Google 설정 안내](docs/AUTH_SETUP.md)에 따라 **package.json 옆의 .env.local**에 `EXPO_PUBLIC_SUPABASE_URL`과 `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`를 지정하세요. 인증에는 프로필 SQL이 필요하며 일정 저장에는 그 다음에 캘린더 SQL을 적용합니다. 기존 DB에서는 먼저 적용 여부를 확인하세요.

```sh
git clone --branch phase08-notifications https://github.com/Woobin96/DAYS.git
cd DAYS
npm ci
npm run start
```

- Android는 Android Studio 에뮬레이터를 실행하고 터미널에서 a를 누르거나 `npm run android`를 실행합니다.
- iOS는 macOS에서 Xcode Simulator를 열고 i를 누르거나 `npm run ios`를 실행합니다.
- 실기기는 SDK 58을 지원하는 Expo Go에서 개발 서버 QR을 엽니다. 네이티브 리소스 검증은 [빌드 가이드](docs/NATIVE_BUILD_GUIDE.md)를 따릅니다.
- Web은 `npm run web` 실행 후 터미널의 URL을 엽니다.
- 인증용 네이티브 링크는 앱 스킴을 포함한 디버그 앱에서 테스트합니다. Web은 `npm.cmd run web -- --localhost --port 8096`으로 등록한 주소와 일치시킵니다.
- 유효한 세션이 없으면 로그인 화면이 열립니다. 설정이 없는 개발 빌드에서는 **Preview Mode 시작**을 누를 수 있습니다. 새로고침하면 다시 진입해야 합니다. 배포본은 미리보기를 제공하지 않습니다.

PowerShell이 npm.ps1을 차단하면 아래처럼 실행합니다. 개발 서버와 검사는 각각 별도 터미널에서 실행합니다.

```powershell
npm.cmd ci
npm.cmd run start
npm.cmd run web
npm.cmd run typecheck
npm.cmd test
```

## Today 둘러보기

로그인 후 Today에서 날짜를 선택하거나 주간 스트립을 좌우로 밀어 이동합니다. 연월을 누르면 선택한 날짜의 Calendar가 열립니다. 오늘 버튼은 현재 날짜로 돌아옵니다. + 메뉴에서 디데이와 할 일을 바로 추가할 수 있습니다.

개발용 Preview에서는 예시 일정과 디데이, 할 일을 표시합니다. 체크 변경은 메모리에만 남습니다. Today는 Calendar와 같은 계정별 일정 저장소를 읽습니다. 디데이는 별도 SQL을 적용한 계정에서 사용할 수 있습니다. 할 일은 Phase 05 SQL 적용 후 Task·Today·Calendar에서 함께 사용합니다. 반복 일정과 주간·일간·목록 보기 연결은 개발 중입니다. [Today 화면과 데이터 규칙](docs/TODAY_SPEC.md)

## Phase 04 · D-Day

디데이 적용 이력은 [Phase 04 가이드](docs/DDAY_DATA_MODEL.md)에서 확인하세요. 이미 적용된 파일은 실행하지 않습니다. 사진 선택 모듈이 추가되어 기존 네이티브 앱은 다시 빌드해야 합니다. 앱 버전과 인증 설정은 그대로입니다.

[디데이 등록·편집](docs/DDAY_SPEC.md) · [계산 정책](docs/DDAY_CALCULATION_POLICY.md) · [Calendar 연동](docs/CALENDAR_SPEC.md)

## Phase 05 · Task

Phase 04까지 적용한 Supabase 프로젝트에서 [사전 확인 및 검증 SQL](docs/TASK_DATA_MODEL.md)을 먼저 실행하세요. 미적용 상태를 확인한 경우에만 [202612160002_tasks.sql](supabase/migrations/202612160002_tasks.sql) 전체를 한 번 적용합니다. 기존 파일은 재실행하지 않습니다. 추가 키와 SDK는 필요 없습니다.

[할 일과 체크리스트 사용법](docs/TASK_SPEC.md) · [반복과 마감일 규칙](docs/TASK_RECURRENCE_POLICY.md)

## Phase 06 · MY

프로필 편집, 앱 시작 화면, 달력 표시 설정, 내 데이터 확인과 JSON·CSV 저장, 개인정보 처리방침 및 이용약관 초안, 탈퇴 절차를 추가했습니다.

Phase 05까지 반영한 프로젝트에서 [사전 확인과 배포 순서](docs/MY_SETUP.md)에 따라 신규 SQL **202612160003_my_privacy.sql**만 적용하세요. 탈퇴는 별도 서버 함수 배포와 인증 메일 설정까지 필요합니다. 기기용 앱은 다시 빌드하세요. [설계와 미확정 운영 정책](docs/MY_PRIVACY.md)

## 검증

`npm run typecheck`는 엄격한 타입 검사, `npm test`는 테마·날짜·인증 입력·콜백·저장소·할 일 반복·진행률·설정·데이터 내보내기·계정 삭제 제어 테스트입니다. `npx expo install --check`와 `npx expo export --platform all`로 의존성과 번들을 확인합니다. [플랫폼별 QA 기록](docs/QA_CHECKLIST.md)

## 구성

- Expo 58, React Native 0.88, React 19.3, TypeScript 6, Expo Router, Reanimated, Safe Area Context, Expo Constants, AsyncStorage를 사용합니다. [설치 버전](docs/CHANGELOG.md)
- `app/(auth)`와 `app/(tabs)`는 진입 및 탭 경로입니다. 화면은 `src/features/{auth,today,calendar,dday,task,account}`에 있습니다.
- `src/components`와 `src/theme`는 공통 UI, `src/constants`는 브랜드, `src/utils`는 표시용 날짜 도구입니다.
- `src/types`, `src/services`, `src/storage`는 모델, 서비스 계약, 저장 경계입니다. `assets`에 로고와 Pretendard 및 라이선스가 있습니다.
- `tests`는 단위 테스트, `docs`는 설계와 QA 기록입니다. `app/auth`에 콜백, `src/services/auth`에 SDK 연동, `supabase/migrations`에 프로필과 RLS 정의가 있습니다. [인증 구조](docs/AUTH_ARCHITECTURE.md)

[개발 계획](docs/DEVELOPMENT_PLAN.md)에서 단계별 범위를 확인할 수 있습니다.
