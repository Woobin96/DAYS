# 네이티브 빌드 가이드

현재는 Expo 관리형 프로젝트다. Node 24와 npm ci로 시작한다. Android는 Android Studio, SDK, 호환 JDK와 에뮬레이터 또는 USB 기기를 준비해 npx expo run:android를 실행한다. iOS는 macOS와 Xcode에서 npx expo run:ios를 실행한다. Android의 상태 표시줄·제스처·3버튼 내비게이션과 iOS의 노치·홈 인디케이터를 각각 확인한다. 실제 아이콘과 시작 화면은 릴리스 빌드에서도 확인한다.

## 향후 네이티브 확장 순서

1. brand.json의 패키지 식별자와 스킴을 확정한다. SDK 호환성을 확인하고 해당 단계에 필요한 expo-dev-client 및 관련 모듈만 추가한다.
2. Expo Config Plugin 원본은 plugins, 네이티브 모듈과 확장 템플릿은 modules에 버전 관리한다. Android Kotlin AppWidget·Jetpack Glance·WorkManager 등록과 iOS Swift·SwiftUI·WidgetKit 타깃 및 App Groups entitlement를 플러그인에서 재현한다. 중복 등록을 막는다.
3. android와 ios는 생성물이다. 직접 편집한 코드가 있다면 먼저 원본으로 이관하고 커밋한다. npx expo prebuild --clean은 생성 디렉터리를 삭제하므로 깨끗한 별도 체크아웃에서 실행한다. 재생성 전후 Manifest, Gradle, Xcode 타깃과 서명 권한을 대조한다.
4. EAS Build를 사용할 때는 프로젝트 연결 후 eas build:configure로 development 프로필을 구성하고 eas build --profile development --platform android 또는 ios를 실행한다. 설치 후 npx expo start --dev-client로 확인한다. 네이티브 변경 시 다시 빌드한다.
5. 알림은 실제 기기에서 권한·토큰·클릭·백그라운드 전환을, 위젯은 타임라인·재부팅·로그아웃을 검증한다. 서명 키와 서비스 자격 증명은 저장소에 넣지 않는다.

[Expo Prebuild](https://docs.expo.dev/workflow/prebuild/) · [Development Builds](https://docs.expo.dev/develop/development-builds/introduction/)
