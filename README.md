<img src="assets/brand/days-logo.svg" width="84" alt="DAY SPLIT" />

# DAYS · 데이즈

나의 모든 순간을 기록하다.

일정, 디데이, 할 일과 Google Calendar를 한곳에서 관리하는 한국어 캘린더 앱입니다.

## Android 다운로드 · 0.1.8

**[DAYS 0.1.8 APK 다운로드 (ARM64 · 36.8 MiB)](https://github.com/Woobin96/DAYS/releases/download/v0.1.8/DAYS-0.1.8-day-split-arm64.apk)**

[릴리스 노트](https://github.com/Woobin96/DAYS/releases/tag/v0.1.8) · [이전 버전](https://github.com/Woobin96/DAYS/releases) · [DAY SPLIT 화면과 검증 기록](docs/day-split/README.md)

기존 GitHub 0.1.6과 같은 키로 서명했습니다. APK를 열고 **업데이트**를 선택한 뒤 MY에서 버전이 0.1.8인지 확인하세요. 이전 EAS 설치본과 서명이 달라 설치가 거부되면 앱을 삭제하거나 데이터를 초기화하지 말고 같은 서명의 업데이트를 사용하세요.

<details>
<summary>파일 무결성 확인</summary>

- 패키지 `com.woobin96.days` · 버전 코드 9 · ARM64
- SHA-256 `91ed2b6c24bd330ff0c0771c71a3010224edc032b4fc3b358e3f98403201d9b8`

</details>

## 0.1.8에 포함된 기능

- **DAY SPLIT** · 런처, 스플래시, 로그인, 알림과 웹에 새 브랜드 심볼을 적용했습니다.
- **[플로팅 탭 바](docs/FLOATING_GNB.md)** · Today, Calendar, D-Day, Task, MY를 전환합니다.
- **[DAYS FRIENDS](docs/DAYS_FRIENDS.md)** · 처음 고른 친구와 시작해 누적 출석 7일마다 기본 친구를 만납니다. 기본 9종 외에 할 일 완료 10·30·50회에 [히든 친구 3종](docs/SECRET_FRIENDS.md)을 만날 수 있습니다.
- **[알림 V2](docs/notification-v2/README.md)** · 새 일정에 기본 알림 시간이 적용됩니다. 잠금 화면에 제목을 표시하고 싶지 않다면 MY → 알림 설정 → 알림 내용 숨기기를 켜세요. 웹에서는 앱 내 알림을 지원합니다.
- **[Android 위젯 6종](docs/WIDGET_INTEGRATION.md)** · 홈 화면을 길게 눌러 오늘 날짜, 디데이, 오늘의 일정, 할 일, [월간 캘린더](docs/MONTH_WIDGET.md), Overview를 추가하세요. 할 일은 위젯에서 연 앱 상세 화면에서 완료할 수 있습니다.
- **[Google Calendar 연동](docs/GOOGLE_CALENDAR.md)** · MY에서 쓰기 가능한 캘린더를 선택하면 디데이도 종일 일정으로 동기화할 수 있습니다. 대기 안내가 남으면 D-Day 탭에서 Google 동기화 다시 시도를 누르세요.

## 서버 운영 및 개발 환경

APK 사용자에게는 SQL 실행이 필요하지 않습니다. 별도 Supabase 환경을 운영한다면 기존 적용 이력을 먼저 확인하세요. 이미 적용한 마이그레이션은 다시 실행하지 마세요.

[Google Calendar 및 디데이](docs/GOOGLE_CALENDAR_SETUP.md) · [알림 기본 설정](docs/NOTIFICATION_SETUP.md) · [친구 출석](docs/attendance/README.md) · [알림 V2 배포 순서](docs/notification-v2/README.md) · [위젯과 네이티브 빌드](docs/NATIVE_BUILD_GUIDE.md)

## 설치와 실행

Node.js 24 LTS와 npm 11을 권장합니다. [Supabase·Google 설정 안내](docs/AUTH_SETUP.md)에 따라 **package.json 옆의 .env.local**에 `EXPO_PUBLIC_SUPABASE_URL`과 `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`를 지정하세요. 인증에는 프로필 SQL이 필요하며 일정 저장에는 그 다음에 캘린더 SQL을 적용합니다. 기존 DB에서는 먼저 적용 여부를 확인하세요.

```sh
git clone --branch main https://github.com/Woobin96/DAYS.git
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
