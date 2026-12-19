# DAYS · 데이즈

나의 모든 순간을 기록하다.

## Android 설치

**[DAYS 0.1.3 APK 다운로드](https://github.com/Woobin96/DAYS/releases/download/v0.1.3-phase08/DAYS-0.1.3-phase08-arm64.apk)** · [릴리스 정보와 SHA-256](https://github.com/Woobin96/DAYS/releases/tag/v0.1.3-phase08)

Android 7.0 이상 ARM64용입니다. 이 저장소의 0.1.1 및 0.1.2 APK 위에 업데이트할 수 있습니다. 별도 EAS 빌드는 서명 키가 달라 덮어쓸 수 없습니다. EAS로 설치했다면 같은 EAS 프로젝트에서 빌드한 업데이트를 사용하세요.

MY → 앱 버전에서 0.1.3을 확인하세요. 디데이를 삭제하면 연결된 Google 일정도 삭제됐는지 확인합니다. 대기 안내가 남으면 D-Day 탭에서 **Google 동기화 다시 시도**를 누르세요.

MY → 알림 설정 → 전체 알림을 켜고 기기 권한을 허용하세요. **기기 테스트 알림**으로 알림창을 확인합니다. **이 기기에서 서버 푸시 사용**을 켜면 서버 푸시 테스트도 가능합니다. 접수와 실제 수신은 구분됩니다.

[Phase 08 소스](https://github.com/Woobin96/DAYS/tree/phase08-notifications) · [알림 설정과 검증 방법](https://github.com/Woobin96/DAYS/blob/phase08-notifications/docs/NOTIFICATION_SETUP.md)

개인 일정, 디데이, 할 일, Google Calendar를 한곳에서 관리하기 위한 한국어 앱입니다. Phase 00의 화면과 테마, Phase 01 인증에 Phase 02 Today 대시보드를 연결했습니다. 실제 서비스 적용과 실계정 검증은 남아 있습니다.

## 설치와 실행

Node.js 24 LTS와 npm 11을 권장합니다. [Supabase·Google 설정 안내](docs/AUTH_SETUP.md)에 따라 **package.json 옆의 .env.local**에 `EXPO_PUBLIC_SUPABASE_URL`과 `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`를 지정하세요. 인증에는 프로필 SQL이 필요하며 일정 저장에는 그 다음에 캘린더 SQL을 적용합니다. 기존 DB에서는 먼저 적용 여부를 확인하세요.

```sh
git clone https://github.com/Woobin96/DAYS.git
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

로그인 후 Today에서 날짜를 선택하거나 주간 스트립을 좌우로 밀어 이동합니다. 연월을 누르면 선택한 날짜의 Calendar가 열립니다. 오늘 버튼은 현재 날짜로 돌아옵니다. + 메뉴에서 등록 예정 항목을 확인할 수 있습니다.

개발용 Preview에서는 예시 일정과 디데이, 할 일을 표시합니다. 체크 변경은 메모리에만 남습니다. 실제 계정에서는 원본 서비스 연결 전까지 빈 상태가 표시됩니다. [Today 화면과 데이터 규칙](docs/TODAY_SPEC.md)

## 검증

`npm run typecheck`는 엄격한 타입 검사, `npm test`는 테마·날짜·인증 입력·콜백·저장소 테스트입니다. `npx expo install --check`와 `npx expo export --platform all`로 의존성과 번들을 확인합니다. [플랫폼별 QA 기록](docs/QA_CHECKLIST.md)

## 구성

- Expo 58, React Native 0.88, React 19.3, TypeScript 6, Expo Router, Reanimated, Safe Area Context, Expo Constants, AsyncStorage를 사용합니다. [설치 버전](docs/CHANGELOG.md)
- `app/(auth)`와 `app/(tabs)`는 진입 및 탭 경로입니다. 화면은 `src/features/{auth,today,calendar,dday,task,account}`에 있습니다.
- `src/components`와 `src/theme`는 공통 UI, `src/constants`는 브랜드, `src/utils`는 표시용 날짜 도구입니다.
- `src/types`, `src/services`, `src/storage`는 모델, 서비스 계약, 저장 경계입니다. `assets`에 로고와 Pretendard 및 라이선스가 있습니다.
- `tests`는 단위 테스트, `docs`는 설계와 QA 기록입니다. `app/auth`에 콜백, `src/services/auth`에 SDK 연동, `supabase/migrations`에 프로필과 RLS 정의가 있습니다. [인증 구조](docs/AUTH_ARCHITECTURE.md)

[개발 계획](docs/DEVELOPMENT_PLAN.md)에 따라 다음 단계에서 캘린더, 디데이, 할 일을 차례로 추가합니다. Google 동기화와 푸시·위젯은 후속 단계에서 별도로 구현합니다.
