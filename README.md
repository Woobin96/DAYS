# DAYS · 데이즈

나의 모든 순간을 기록하다.

개인 일정, 디데이, 할 일, Google Calendar를 한곳에서 관리하기 위한 한국어 앱입니다. Phase 00에서는 개발용 미리보기로 화면 구성과 테마를 확인할 수 있습니다.

## 설치와 실행

Node.js 24 LTS와 npm 11을 권장합니다. 저장소 루트에서 실행합니다. 필수 환경 변수는 없습니다.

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
- 첫 화면에서 **Preview Mode 시작**을 누릅니다. 새로고침하면 다시 진입해야 합니다. MY에서 선택한 테마만 기기에 남습니다. 배포본은 로그인 준비 화면까지만 열립니다.

PowerShell이 npm.ps1을 차단하면 아래처럼 실행합니다. 개발 서버와 검사는 각각 별도 터미널에서 실행합니다.

```powershell
npm.cmd ci
npm.cmd run start
npm.cmd run web
npm.cmd run typecheck
npm.cmd test
```

## 검증

`npm run typecheck`는 엄격한 타입 검사, `npm test`는 테마 복원과 서울 기준 날짜 표시 테스트입니다. `npx expo install --check`와 `npx expo export --platform all`로 의존성과 번들을 확인합니다. [플랫폼별 QA 기록](docs/QA_CHECKLIST.md)

## 구성

- Expo 58, React Native 0.88, React 19.3, TypeScript 6, Expo Router, Reanimated, Safe Area Context, Expo Constants, AsyncStorage를 사용합니다. [설치 버전](docs/CHANGELOG.md)
- `app/(auth)`와 `app/(tabs)`는 진입 및 탭 경로입니다. 화면은 `src/features/{auth,today,calendar,dday,task,account}`에 있습니다.
- `src/components`와 `src/theme`는 공통 UI, `src/constants`는 브랜드, `src/utils`는 표시용 날짜 도구입니다.
- `src/types`, `src/services`, `src/storage`는 모델, 서비스 계약, 저장 경계입니다. `assets`에 로고와 Pretendard 및 라이선스가 있습니다.
- `tests`는 단위 테스트, `docs`는 설계와 QA 기록입니다.

[개발 계획](docs/DEVELOPMENT_PLAN.md)에 따라 인증, 데이터 기반, 캘린더, 디데이, 할 일을 차례로 추가합니다. Google 동기화와 푸시·위젯은 후속 단계에서 별도로 구현합니다.
