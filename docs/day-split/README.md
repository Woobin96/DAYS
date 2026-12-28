# DAYS 0.1.8 (9) · DAY SPLIT Brand Renewal

[공식 SVG](../../assets/brand/days-logo.svg) 한 파일을 기준으로 내보낸다. D, 수평선, 원형 포인트의 경로와 브랜드 컬러를 유지한다. 런처는 #17181C 배경을 끝까지 채우고 앱 테마와 스플래시 배경은 기존 #121418을 유지한다.

## 적용 범위

- app.config.ts의 공용 아이콘은 Android 레거시와 iOS에 적용한다. Android의 둥근 아이콘, 전경·배경, 테마 아이콘은 Expo Prebuild가 생성한다. 알림 V2의 기존 Expo 및 FCM 메타데이터는 동일한 흰색 투명 PNG를 참조한다. 스플래시 너비와 초기화 동작은 그대로다.
- src/components/BrandMark.tsx를 로그인, 세션 확인 및 오류의 기존 Brand 영역, 테마 초기화 화면에서 사용한다. 라이트에서는 점을 Midnight으로 표시한다. Google 버튼과 기능 아이콘은 유지한다.
- 회원가입, 비밀번호 재설정, 홈과 MY, 위젯 6종의 별도 이미지 로고는 없었다. 기존 글자, 프로필, DAYS FRIENDS와 위젯 미리보기를 유지했다. 앱 아이콘을 사용하는 시스템 영역은 런처 리소스를 따른다.
- Web은 기존 Expo 단일 페이지 템플릿에 public/day-split 경로의 PNG와 매니페스트를 연결했다. 기존 서비스 워커와 별도 OG 이미지가 없었다. favicon.ico는 Expo가 생성한다. 재배포 후 이전 아이콘이 보이면 HTML과 favicon.ico의 캐시를 갱신한다.
- 기존 기본 로고 2개와 미채택 시안은 27aee5d에서 복원할 수 있다. 변경 파일 전체는 git diff --name-status 27aee5d HEAD로 확인한다.

## 에셋 재생성

Chrome과 playwright-core 1.66.0을 사용할 수 있는 환경에서 루트의 node scripts/day-split.cjs를 실행한다. 렌더러는 앱 의존성이 아니다. 별도 설치한 경우 NODE_PATH를 해당 node_modules로 지정한다. PNG가 커밋되어 있어 일반 빌드에는 필요 없다.

| 경로 | 파일 | 크기 |
| --- | --- | --- |
| assets/brand | days-logo.svg, days-symbol.svg | 120 단위 뷰박스 |
| assets/brand | days-icon.png, days-adaptive-foreground.png, days-adaptive-background.png, days-monochrome.png, days-splash.png, days-notification.png | 1024² |
| assets/brand | days-light.png, days-dark.png | 256² |
| public/day-split | icon-180.png, icon-192.png, icon-512.png | 180², 192², 512² |
| public/day-split | favicon-16.png, favicon-32.png, favicon-48.png | 16², 32², 48² |

## 미리보기

Android는 Prebuild 출력으로 합성한 예시다. 테마 색과 실제 마스크는 기기마다 다르다.

![Android](android.png)

| Chrome 라이트 | Chrome 다크 | MY 모의 계정 |
| --- | --- | --- |
| ![라이트](login-light.png) | ![다크](login-dark.png) | ![MY](my.png) |

## 검증

- PASS · TypeScript, Node 단위 테스트 89개, Android 위젯 Robolectric 11개, Expo Web 및 iOS 번들, Android Prebuild와 로컬 ARM64 assembleRelease.
- PASS · 투명 전경의 최대 반경 304px 미만으로 1024px 기준 안전 반경 약 313px 안에 있다. 알림 원본은 흰색과 알파만 사용한다. 5개 밀도의 PNG와 런처 XML, APK의 일반·원형·테마 리소스 및 알림 메타데이터를 확인했다.
- PASS · 로컬 Chrome과 모의 계정에서 시스템 테마 전환, 회원가입, 로그인, 첫 캐릭터 선택, MY, 알림 설정과 일정 추가 화면을 확인했다. 실제 서버에는 쓰지 않았다.
- ESLint · 변경 파일 중 Session.tsx에 기존 오류 3건과 경고 3건이 남는다. 27aee5d와 동일한 effect의 상태 변경, 렌더 중 ref 참조, 중복 import 및 effect 정리 경고다. 인증 흐름은 변경하지 않았다.
- PASS · DAYS-0.1.8-day-split-arm64.apk의 apksigner 검증과 zipalign -c -P 16 4 통과. 로컬 0.1.7(8)과 패키지 com.woobin96.days, ARM64 및 인증서 SHA-256이 동일하다. 코드가 9로 증가했다. APK SHA-256은 91ed2b6c24bd330ff0c0771c71a3010224edc032b4fc3b358e3f98403201d9b8이다.
- NOT TESTED · Android 실기기 설치, One UI 홈·서랍·테마 아이콘·최근 앱·앱 정보, 시스템 스플래시, 실제 푸시와 위젯 갱신, 폴드 양 화면, iOS 네이티브 빌드, 설치형 PWA 및 배포 캐시.
- NOT TESTED · 실제 업데이트 후 세션, 일정, 캐릭터, 출석, 알림 설정 유지. 동일 서명의 0.1.7 위에 앱 삭제 없이 업데이트하고 위 항목을 대조한다. 서명 충돌이 나면 기존 앱과 데이터를 지우지 말고 설치본의 출처를 확인한다.

SQL, Edge Function, Firebase, 키스토어 변경이 없다. 공개 APK와 main은 변경하지 않았다.
