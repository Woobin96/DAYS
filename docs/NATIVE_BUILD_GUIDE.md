# 네이티브 빌드 가이드

## 신규 PC에서 시작

1. Node.js 24 LTS, npm 11, Git을 설치한다. Windows는 가능하면 짧은 영문 경로에서 시작한다. 이 단계의 로컬 검증 도구는 JDK 21, Android SDK Platform 37, Build Tools 37.0.0, Platform Tools, NDK 27.1.12297006, CMake 3.22.1이다. Android Studio에서 설치 후 JAVA_HOME과 ANDROID_HOME을 확인한다.
2. `git clone --branch feature/phase09-home-widget https://github.com/Woobin96/DAYS.git` 후 DAYS에서 `npm ci`를 실행한다. PowerShell에서 스크립트가 차단되면 npm.cmd와 npx.cmd를 사용한다. [공개 연결 설정](AUTH_SETUP.md)에 따라 .env.local을 구성한다.
3. [알림 설정](NOTIFICATION_SETUP.md)에 따라 기존 패키지와 일치하는 google-services.json 파일의 로컬 경로를 GOOGLE_SERVICES_JSON으로 설정한다. 저장소에 파일이나 서명 키를 넣지 않는다. 서버 관리자 키는 필요하지 않다. 위젯 전용 환경변수는 없다.
4. 타입 검사와 전체 테스트를 통과한 뒤, Android가 연결된 PC에서 아래 순서대로 실행한다. Expo Go에는 앱 전용 Kotlin 수신기가 포함되지 않는다.

```powershell
npm.cmd run typecheck
npm.cmd test
npx.cmd expo prebuild --platform android --no-install
npx.cmd expo run:android
```

Prebuild는 네이티브 파일을 다시 생성할 수 있다. 원본은 `plugins/days-widget`에 둔다. 기존 수동 변경이 있으면 먼저 별도로 보존한다. 깨끗한 별도 체크아웃에서만 재생성을 시험한다. `android/app/src/main/AndroidManifest.xml`에 DaysDateWidget이 한 번, Kotlin 파일과 days_widget_ 리소스가 생성되는지 확인한다. 설정 플러그인의 Android 모드는 iOS용 네이티브 코드를 추가하지 않는다.

### 선택적 Android 단위 테스트

아래 명령은 생성한 android 디렉터리에서 실행한다. 테스트 전용 Gradle 스크립트가 이 실행에만 JUnit과 Robolectric을 추가한다. 최초 실행 시 Maven 다운로드가 필요하다. 실제 OS 런처 확인은 별도로 한다.

```powershell
cd android
.\gradlew.bat :app:testDebugUnitTest --init-script ../tests/widget-native/check.gradle --tests "com.woobin96.days.widget.DaysDateWidgetTest"
```

### Windows 로컬 빌드 참고

이 프로젝트의 기존 gesture-handler와 Reanimated의 C++ 생성 경로가 Windows Ninja의 길이 제한을 넘을 수 있다. 이 경우 우선 짧은 경로 또는 EAS Linux 빌드를 사용한다. 로컬 검증은 전용 복사본의 app 모듈 defaultConfig에서 CMake에 `-DCMAKE_OBJECT_PATH_MAX=240`을 전달하고 병렬 컴파일을 3개로 제한했다. gesture-handler의 긴 이름을 가진 RNGestureHandlerDetectorShadowNode.cpp 한 파일만 빌드 복사본의 해당 모듈 android 폴더에 짧은 이름으로 복사했다. CMake가 원본 대신 복사본 하나만 컴파일하도록 하고 기존 헤더 디렉터리를 PRIVATE로 지정했다. 앱 저장소의 라이브러리, 배포용 플러그인과 EAS 설정에는 이 우회 처리가 없다.

## 기존 EAS 프로젝트로 APK 만들기

기존 계정의 접근 권한과 `eas.json`의 preview 환경을 확인한다. EAS에 등록한 공개 Supabase URL과 공개 키, GOOGLE_SERVICES_JSON 파일형 변수와 기존 서명 자격 증명을 그대로 사용한다. 프로젝트·Firebase 앱을 다시 만들지 않는다. Git에 android가 없으므로 EAS가 Prebuild에서 플러그인을 실행한다.

```sh
npx eas-cli whoami
npx eas-cli project:info
npx eas-cli build --platform android --profile preview
```

네이티브 코드는 APK를 다시 빌드하고 설치해야 한다. GitHub ARM64 APK와 EAS APK의 서명이 다를 수 있다. 업데이트 설치는 같은 키로 서명한 빌드를 사용한다. iOS WidgetKit은 후속 범위다.

## 실기기 확인 순서

1. 테스트 Android 기기에 APK를 설치한 뒤 DAYS를 한 번 연다. MY에서 0.1.4를 확인하고 홈 화면으로 돌아간다.
2. 홈을 길게 눌러 위젯 목록에서 DAYS → **DAYS · 오늘 날짜**를 찾는다. 2×2로 추가하고 하나 더 추가한다. 두 인스턴스의 월·일과 요일을 서울 현지 날짜와 대조한다.
3. 가로와 세로 크기를 변경하고 시스템 글자 크기, 다크·라이트, 12·24시간 설정을 바꾼다. 날짜와 요일의 가독성, 둥근 배경과 색상을 확인한다.
4. 앱 실행 중과 최근 앱에서 닫은 상태로 각각 탭한다. 로그인 상태에 맞는 앱 진입과 기존 인증 정책을 확인한다. 로그아웃, 계정 전환, 오프라인에도 날짜 외 계정 데이터가 보이면 안 된다.
5. 한 인스턴스만 삭제하고 나머지를 확인한다. 모두 제거 후 재추가, 서울 자정 경과, 기기 시간대 변경, 재부팅, 업데이트, 강제 중지 후 앱 재실행을 확인한다. 강제 중지는 일반 프로세스 종료와 구분한다.
6. 기존 로그인, Today, 캘린더, 디데이, 할 일, MY와 알림 권한·수신·탭을 회귀 검증한다. 결과는 [QA 기록](QA_CHECKLIST.md)에 기기, OS, 런처별로 남긴다.

[Expo Prebuild](https://docs.expo.dev/workflow/prebuild/) · [EAS Build](https://docs.expo.dev/build/introduction/) · [위젯 구조](WIDGET_ARCHITECTURE.md)
