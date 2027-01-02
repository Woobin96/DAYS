# DAYS 0.4.0 · Android AdMob Phase 01

**테스트 전용** · 2027-01-02 KST. 실제 광고 게재, 앱 준비 심사 통과, 결제 가능 여부는 확인되지 않았다. 이번 구현에는 운영 단위로 요청하는 경로와 구매 기능이 없다.

## 변경 기준과 Git

- 작업 전 `git fetch origin` 결과, 최신 개발 완료 지점은 `feature/days-home-refinement`의 `1b7ea13`이었다. 로컬 변경은 없었다. 기존 HOME 요약, 주간 선택과 일정 타임라인을 포함한다.
- [feature/days-monetization](https://github.com/Woobin96/DAYS/tree/feature/days-monetization)을 위 커밋에서 생성했다. [구현 및 테스트 4922fb6](https://github.com/Woobin96/DAYS/commit/4922fb66692a1fb77cbf5fad2f206191d2bedfb4) 일반 push 성공 후 원격 해시와 HOME 조상 관계를 확인했다. 문서와 캡처는 같은 브랜치에서 별도 커밋으로 관리한다. main 병합 및 강제 push는 하지 않았다.
- 0.3.1(23) → 0.4.0(24). Android 패키지 `com.woobin96.days`, iOS buildNumber 21, EAS 프로젝트 `f4527688-a1c8-4332-a06c-94213f265b3a` 유지.

## SDK와 빌드 설정

[Invertase 공식 가이드](https://docs.page/invertase/react-native-google-mobile-ads)와 설치 패키지의 타입, 플러그인 및 Android 구현을 확인했다. `react-native-google-mobile-ads@17.6.1`을 Expo CLI로 설치했다. peer 범위는 Expo 47 이상, React Native 0.86 이상이다. Android classic 백엔드의 기본 의존성은 Google Mobile Ads 25.5.0, UMP 4.0.0이다.

- React Native 0.88.2, React 19.3.0, strict TypeScript 유지. Expo 호환성 검사에서 기존 5개 모듈에 패치 업데이트가 필요해 SDK 58 내에서 Expo 58.1.5, Linking 58.0.18, Router 58.1.2, Sharing 58.0.25, Splash Screen 58.0.16으로 맞췄다. 잠금 파일과 직접 의존성 라이선스 고지를 갱신했다.
- 동적 `app.config.ts`는 Expo 설치 명령이 자동 편집하지 못해 플러그인을 직접 등록했다. `withAndroidAds`가 공식 Expo 플러그인의 Android 설정만 채택한다. [Google 통합 요건](https://developers.google.com/admob/android/quick-start)과 비교한 프로젝트 설정은 min 24, compile 37, target 36이다.
- 별도 임시 디렉터리에서 Expo Android prebuild를 실행했다. `AndroidManifest.xml`의 `com.google.android.gms.ads.APPLICATION_ID`는 **ca-app-pub-4361477337885002~8578373607**이며 측정 지연, 초기화·로딩 최적화가 true다. 위젯 수신기 8개, FCM 아이콘·색상, MainApplication의 WidgetPackage와 NoticeHistoryPackage도 존재한다. 생성된 android는 Git에 포함하지 않았다.
- iOS 앱 ID 미지정에 대해 공식 플러그인이 경고한다. iOS에는 플러그인 변경을 적용하지 않고 자동 연결도 제외했다. Expo 모듈 자동 연결 결과는 Android 포함, iOS 제외였다. Android 번들에서만 광고 브리지와 공식 데모 단위 두 개를 확인했다. Expo Go에서는 storeClient 판정 후 중단한다. iOS 앱 빌드와 ATT 요청은 실행하지 않았다. 향후 iOS에서 추적 여부, ATT 및 스토어 개인정보 표시를 먼저 심사해야 한다.

### 환경변수

| 이름 | 개발 및 Preview APK | 역할 |
| --- | --- | --- |
| EXPO_PUBLIC_ADMOB_ANDROID_APP_ID | ca-app-pub-4361477337885002~8578373607 | 플러그인과 UMP에 쓰는 앱 식별자 |
| EXPO_PUBLIC_ADMOB_HOME_BANNER_ID | ca-app-pub-4361477337885002/8195230220 | HOME 설정 유효성 검사 |
| EXPO_PUBLIC_ADMOB_DDAY_BANNER_ID | ca-app-pub-4361477337885002/8195230220 | D-Day 독립 설정 |
| EXPO_PUBLIC_ADMOB_MY_NATIVE_ID | ca-app-pub-4361477337885002/1829754549 | MY 독립 설정 |
| EXPO_PUBLIC_ADMOB_ENABLED | true | 정확히 true일 때만 허용 |
| EXPO_PUBLIC_ADMOB_TEST_MODE | true | 누락·오설정·false도 테스트로 강제 |

공개 식별자만 `.env.example`과 기존 `eas.json` Preview 프로필에 추가했다. 로컬 `.env.local`은 기존 값을 보존하고 광고 값만 보충했으며 커밋에서 제외했다. EAS의 기존 preview 환경에서 Supabase 설정과 GOOGLE_SERVICES_JSON 이름을 확인했다. 원격 환경변수 및 키는 변경하지 않았다. store는 production 환경과 AAB 형식을 유지하며 ENABLED=false, TEST_MODE=true다.

앱 ID가 없거나 형식이 틀리면 Android 자동 시작 구성요소의 오류를 피하도록 Manifest에 Google 예제 앱 ID를 사용하고 앱의 광고 처리를 차단한다. 단위 ID 누락 시 해당 위치만 차단한다. 비활성화하면 앱 코드가 광고 모듈을 불러오거나 초기화·요청하지 않는다. Android 네이티브 의존성과 Manifest의 자동 시작 구성요소는 바이너리에 남는다.

**네이티브 빌드가 필요하다.** 최초 적용 및 SDK, App ID, Config Plugin, 네이티브 설정 변경은 새 APK/AAB가 필요하다. 단위 ID와 플래그는 JS 번들 생성 시 반영되므로 개발 서버 재시작 또는 재번들한다. 이 버전의 기기 배포는 EAS로 새 빌드를 설치한다. 기존 앱에 OTA만 적용하지 않는다.

### EAS Preview

[승인된 단일 Android 빌드](https://expo.dev/accounts/qwesadasd/projects/days/builds/6af6aeb0-8519-48c2-b470-b2c812e7117f)는 preview 프로필, internal APK, 기존 원격 기본 키스토어, `--non-interactive --freeze-credentials`로 제출했다. EAS CLI 28.5.0은 향후 cli.appVersionSource 명시가 필요하다고 경고했다. 이번에는 기존 버전 관리 방식을 유지했다.

**P · FINISHED**. EAS에서 2027-01-02 22:36 KST 완료를 확인했다. 빌드 커밋은 `4922fb66692a1fb77cbf5fad2f206191d2bedfb4`다. 로컬 결과물은 `dist/DAYS-0.4.0-preview.apk`이며 Git에는 넣지 않았다. 파일 크기는 110,613,518바이트, SHA-256은 `c64be876edc8d451d3c969415b830912b06f7fc16df65122c80d57268a39241b`다.

| 검사 | 결과 |
| --- | --- |
| 최종 APK | P · ZIP CRC, APK v2 서명 및 콘텐츠 다이제스트 검증. 바이너리 Manifest에서 com.woobin96.days, 0.4.0(24), min 24, target 36 확인 |
| 서명 유지 | P · EAS의 0.3.1(23)과 같은 인증서 SHA-256 `6e62e346015c975da3c126a286c64d50e494ba56b08c2404a248e5de0235de9b`. 같은 패키지이고 코드가 증가했다. 과거 0.1.8 참조 서명과는 다르므로 다른 서명의 설치본에는 덮어쓰지 않는다. |
| 광고 | P · 최종 Manifest에서도 위 실제 App ID, 측정 지연, GMA 공급자, AD_ID 권한 확인. APK 내 SDK 메타데이터는 Ads 25.5.0, UMP 4.0.0이다. Hermes에 두 공식 데모 ID와 설정 검사용 운영 ID가 들어 있다. 실제 요청 트래픽은 N/T다. |
| FCM 및 위젯 | P · Google 서비스 리소스, 기본 알림 아이콘 메타데이터와 DAYS 위젯 수신기 8개 확인 |
| 16KB 정적 검사 | P · APK의 압축하지 않은 .so 112개(4개 ABI 각 28개)의 ZIP 데이터 오프셋이 16,384의 배수다. arm64-v8a·x86_64 ELF 56개에서 PT_LOAD 169개의 p_align이 모두 16,384이고 파일 오프셋과 가상주소의 나머지도 일치했다. |
| 기기 실행 | N/T · 빌드 전후 ADB 연결 기기 0대. 기존 앱 위 설치, 데이터 유지, 16KB 기기 실행과 광고 표시는 미검증이다. |

정적 검사는 로컬에서 APK의 ZIP 헤더, ELF 프로그램 헤더 및 서명 블록을 직접 읽었다. 별도 Android Studio나 Gradle 환경은 만들지 않았다. [Android 16KB 가이드](https://developer.android.com/guide/practices/page-sizes)에 따른 추가 검증은 SDK가 있는 환경에서 `zipalign -v -c -P 16 4 DAYS-0.4.0-preview.apk`와 `adb shell getconf PAGE_SIZE`(16384) 확인 후 앱을 실행하는 것이다. 향후 Play AAB는 다시 검사해야 한다.

## 화면과 요청 수명

| 위치 | 구현 |
| --- | --- |
| HOME | 개인 대시보드의 일정·할 일·루틴·대표 카드·다가오는 일정을 모두 읽은 뒤 스크롤 끝에 배너 한 개. 기존 버튼과 콘텐츠 위치를 보전한다. OUR DAYS에서는 대시보드를 마운트하지 않는다. |
| D-Day | 검색·필터·정렬 및 Hero 제외 후 실제 카드가 3개 이상일 때 세 번째 뒤에만 넣는다. 2열은 첫 두 장 다음에 세 번째를 전폭으로 배치하고 배너 다음부터 두 열로 복귀한다. 순서 편집·드래그 중에는 원래 데이터 순서를 유지하고 광고 행을 뺀다. 저장 모델은 바꾸지 않았다. |
| MY | 일반 메뉴와 계정 동작 아래, 브랜드 문구와 구분선 뒤 스크롤 끝에 한 개. 로딩으로 로그아웃·탈퇴 위치가 밀리지 않는다. [NativeAdView와 NativeAsset](https://docs.page/invertase/react-native-google-mobile-ads/native-ads)으로 광고 표식, 제목, 비율을 유지한 NativeMediaView, CTA와 제공되는 아이콘·광고주·본문·스토어·가격을 배치한다. AdChoices는 우상단 SDK 영역을 비워 둔다. 자체 클릭 핸들러나 덮개가 없다. |

배너는 `INLINE_ADAPTIVE_BANNER`와 Android `TestIds.ADAPTIVE_BANNER`(…9214589741), MY는 `TestIds.NATIVE`(…2247696110)만 사용한다. [공식 테스트 안내](https://developers.google.com/admob/android/test-ads)에 따라 운영 광고를 클릭하지 않는다. 배너는 컨테이너 실측 너비가 300ms 안정된 뒤 마운트한다. 최대 소재 높이 100dp를 로딩 전에 확보한다. 실제 Fold, 회전, 노출 시점의 터치와 스크롤 검증은 남아 있다.

- Intro 종료, 인증된 계정, Android 지원, 설정, 무료 권한, 포그라운드 및 해당 탭 포커스를 확인한다. 공통 AppModal이 열리면 뒤의 광고를 내린다. 인증 전 화면, 로그인용 개발 Preview, Calendar, To-Do, ROUTINE, TOGETHER, FRIENDS, 알림함, 생성·수정, 피커, 문서·설정 상세, 개발자 모드, 위젯에는 광고를 배치하지 않았다. 전면·보상·앱 오픈, 푸시·저장·탭 이동에 따른 강제 노출은 없다.
- 최초 활성화 후 500ms를 기다리며 화면별 재진입 시 이전 준비 시점부터 최소 30초를 둔다. 자체 주기 새로고침은 없다. 광고 실패, no-fill, 15초 시간 초과 시 슬롯을 제거한다. 같은 활성 상태에서 자동 재시도하지 않는다. NativeAd는 화면 이탈, 권한 변경, 계정 교체와 지연 도착 시 destroy한다. SDK·동의 오류는 앱 조회나 저장을 막지 않는다.
- HOME 로고 10회로 기존 Developer Mode에 들어간다. 활성화, 플랫폼, SDK, 강제 테스트 여부, 네 ID 설정 여부, UMP, 요청 자격, 최근 로드와 오류 코드, 광고 제거 모의를 표시한다. 요청 가능은 동의·SDK·권한 기준이며 개발자 모달 자체에는 슬롯이 없다. [Ad Inspector](https://developers.google.com/admob/android/ad-inspector) 진입은 SDK 준비 후에만 제공한다. 실제 실행에는 테스트 기기 등록이 필요할 수 있다.
- DAYS PLUS 권한은 `checking` / `free` / `removed`를 받는다. 현재 기본은 free다. 확인 중과 제거 상태에서는 요청과 여백을 없앤다. 모의 제거는 메모리 전용이며 뒤로 가기로 화면을 확인할 수 있고 개발자 모드 종료 또는 계정 교체 시 사라진다. `days_plus_lifetime`은 후속 일회성 비소모성 상품 계획(목표 3,900원)이다. 구독, 구매 버튼, 결제, 검증, 복원은 없으며 로컬 Boolean을 운영 권한으로 사용하지 않는다.

## 동의와 개인정보

[Google UMP 흐름](https://developers.google.com/admob/android/privacy)에 맞춰 계정의 첫 유효 슬롯에서 정보를 갱신하고 필요한 양식을 표시한 뒤 상태를 다시 읽는다. `OBTAINED` 또는 `NOT_REQUIRED`이면서 `canRequestAds=true`일 때만 요청 설정(PG)을 적용하고 프로세스에서 초기화 Promise를 공유한다. 모든 요청은 비개인 맞춤 설정이다. OBTAINED는 선택 절차 완료를 뜻하며 전체 동의로 간주하지 않는다. 거부 후 UMP가 허용한 범위에서만 요청할 수 있다. 미확정·허용 불가·조회 실패 시 요청을 막는다. 필수 선택 변경 또는 오류 재시도는 MY → 개인정보와 보안 → 광고 개인정보 선택에서 제공한다.

### 개인정보 처리방침 추가안 · 운영자 및 법률 검토 전, 시행일 미정

> Android에서 광고 기능이 켜진 경우 DAYS는 Google AdMob을 통해 광고를 표시하고 Google UMP로 광고 개인정보 선택을 관리합니다. Google SDK는 광고 제공, 측정·분석과 부정 사용 방지를 위해 IP 주소와 이에 따른 대략적 위치, 앱·광고 상호작용, 진단 정보 및 광고 ID·앱 세트 ID 등 식별자를 수집하거나 공유할 수 있습니다. DAYS는 일정·병원·청약·기념일·할 일·루틴·커플 기록, Google Calendar 데이터, 이메일이나 프로필을 광고 타기팅에 보내지 않습니다. 필요한 경우 MY의 광고 개인정보 선택에서 선택을 변경할 수 있습니다.

[Google Play 데이터 공개 안내](https://developers.google.com/admob/android/privacy/play-data-disclosure)를 기준으로 실제 수집·공유, 목적, 광고 ID 사용, 보안 전송과 삭제 관련 답변을 최종 구성과 대조한다. 비개인 맞춤 설정만으로 데이터 수집이 모두 사라지지 않는다. 사업자·처리 근거·보유 기간·국외 이전·연령 정책·문의처는 운영자가 확정해야 한다. 기존 DB 문서와 버전·읽음 기록은 그대로 두었다. 이 초안이나 읽음 기록은 동의가 아니다.

## 캡처와 QA

아래는 Chrome 390×844, 서울 기준 2027-01-02 14:30으로 고정한 개발용 Web Preview다. 광고 설정을 넣어도 미지원 환경에서 SDK가 시작되지 않고 기존 화면이 유지되는지 검사했다. Android 테스트 광고 캡처는 연결 기기가 없어 N/T다. 광고 목업은 사용하지 않았다.

| HOME | HOME 하단 | D-Day |
| --- | --- | --- |
| ![HOME](admob/home.png) | ![HOME 하단](admob/home-lower.png) | ![D-Day](admob/dday.png) |

| MY 하단 | Developer Mode |
| --- | --- |
| ![MY](admob/my.png) | ![미지원 상태 및 모의 제거](admob/diagnostics.png) |

P는 해당 열의 검증 통과, F는 실패, N/A는 해당 없음, N/T는 미실행이다. 정책·모의 응답·Web 검증은 기기 성공 판정에 포함하지 않는다.

| 항목 | 로컬 검증 | 실제 Android |
| --- | --- | --- |
| ADS-001 초기화 | P · 설정 순서, 동시 호출 및 준비 실패 모의 응답 | N/T |
| ADS-002 HOME 배너 | N/T · 실제 소재 | N/T |
| ADS-003 D-Day 배너 | N/T · 실제 소재 | N/T |
| ADS-004 MY Native Advanced | N/T · 실제 소재 및 AdChoices | N/T |
| ADS-005 3장 미만 | P · 행 계산, Web 1장 | N/T |
| ADS-006 3장 이상 | P · 세 번째 다음 행 계산 | N/T |
| ADS-007 정렬 | P · 역순 데이터와 원본 순서 보존 | N/T |
| ADS-008 필터·검색 | P · 필터 결과 배열 및 길이 적용 | N/T |
| ADS-009 보기 모드 | P · 1·2열 계산, Web 보기 메뉴 | N/T |
| ADS-010 편집·드래그 | P · 정책상 배너 제외 | N/T |
| ADS-011 중복 방지 | P · 단일 초기화·단일 행 | N/T |
| ADS-012 ID 누락 | P · 위치별 유효성 및 앱 ID 차단 | N/T |
| ADS-013 로드 실패 | P · 네이티브 요청 거절과 오류 코드 모의 응답 | N/T |
| ADS-014 no-fill | P · 모의 응답 | N/T |
| ADS-015 오프라인 | P · 네트워크 오류 모의 응답 | N/T |
| ADS-016 빠른 전환 | P · 지연·재진입 간격 계산 및 모의 포커스 전환 | N/T |
| ADS-017 백그라운드·복귀 | P · 모의 AppState에서 슬롯 해제와 즉시 재요청 차단 | N/T |
| ADS-018 동의 허용 | P · 정보 갱신, 양식 및 선택 변경 모의 응답 | N/T |
| ADS-019 동의 거부 | P · canRequestAds=false 및 미확정 상태 차단 | N/T |
| ADS-020 동의 조회 실패 | P · 갱신·양식·정보 읽기 실패 모의 응답 | N/T |
| ADS-021 모의 제거 | P · Web에서 켜기, 종료, 10회 재진입 후 무료 상태 확인 | N/T |
| ADS-022 제거 시 요청 차단 | P · 세 위치 확인 중·제거 정책 | N/T |
| ADS-023 제거 시 여백 | P · 배너 행 제거 계산 | N/T |
| ADS-024 계정 변경 | P · 계정 키 변경 시 모의 제거 초기화와 지연 NativeAd 해제 | N/T |
| ADS-025 미지원 | P · Web, iOS 번들과 자동 연결 검사. Expo Go·iOS 실행 N/T | N/A |
| ADS-026 운영 요청 차단 | P · 테스트 플래그 누락·false, 데모 ID만 반환 | N/T |
| ADS-027 비활성화 | P · 전체 차단 정책, store 설정 검사 | N/T |
| ADS-028 개발자 진단 | P · Chrome 미지원 표시, 진입 및 종료 | N/T · Ad Inspector 포함 |
| ADS-029 금지 화면 | P · Web 탭 이동 및 배포본 인증 보호 | N/T |

### 검증 이력과 회귀

- **P** · 별도 Chrome 테스트에서 실제 Provider·useSlot을 React DOM으로 실행했다. SDK·세션·화면 포커스·AppState를 모의 구현했다. Intro, 확인 중, 제거, 100ms 이탈, 모달, 백그라운드와 동의 불허에서 슬롯이 차단됐다. 세 계정 키에서 UMP 갱신 3회, 설정과 초기화 각각 1회, 허용된 두 진입에서만 데모 슬롯 2회였다. 광고망 및 네이티브 렌더링은 이 검사에 포함되지 않는다.
- **P** · `npm ci`, `npx expo install --check`, `node scripts/licenses.mjs`, `npm run typecheck`, `npm test` 187/187(기존 181, 광고 6), `git diff --check`. 초기 Expo 권장 패치 불일치와 콜백 타입 오류를 수정 후 재검사했다.
- **P** · `expo export --platform all`의 Android·iOS Hermes, Web. 첫 시도는 실행 중 추가된 resource.ts 해석 실패로 중단됐으며 최종 코드로 재실행해 성공했다. 배포 Web에서 /, /dday, /my, /task 직접 진입 시 로그인, 예시와 개발 진입점 미노출 확인.
- **P** · Chrome 개발 Preview에서 HOME 요약, Calendar·To-Do·D-Day·MY 탭 전환과 복귀, 진단 토글을 확인했다. 라이트 캡처와 다크 320·768·1024·390px 폭 변경에서 문서 가로 넘침을 검사했다. 브라우저에서 실제 광고 영역의 안정성은 평가할 수 없다.
- **N/T** · 작은 Android 기기, Galaxy Fold 접힘·펼침, 회전, 글자 확대, 광고 앞뒤 레이아웃과 오클릭, GNB 겹침, 영상·CTA·제공된 광고주 정보와 AdChoices 가시성. [Google 네이티브 광고 표시 요건](https://support.google.com/admob/answer/6329638?hl=en)을 실제 소재로 재확인해야 한다.
- **N/T** · 실제 로그인·회원가입·계정 교체, HOME/Calendar/D-Day/To-Do/ROUTINE/TOGETHER 데이터 및 저장, Google Calendar, FRIENDS 출석·해금, 일반·Emoji·캐릭터 푸시, 기념일 알림, 위젯 런처, Intro, Global Toast, 피커, Developer Mode와 Floating Liquid GNB의 기기 회귀. 기존 단위 테스트는 통과했다. 운영 SQL, RLS, Edge Function, Google 연동과 알림·위젯 원본은 변경하지 않았다.
- **N/A** · 이번 단계의 실제 과금·복원, 운영 광고 게재와 클릭, iOS 광고, 전면·보상형·앱 오픈 광고.

### 2027-01-03 · 0.4.0(25) 시작 중단 수정 — 실기기 시작 P, 광고 출시 NO-GO

- Android API 37 arm64 기기에서 24번 설치본의 DAYS 크래시 16건 모두 `Unable to get provider androidx.startup.InitializationProvider` → `androidx.work.WorkManagerInitializer` → `Failed to create an instance of androidx.work.impl.WorkDatabase`였다. 설치본과 보관한 24번 APK의 전체 해시는 다르지만 두 DEX, Manifest, 서명 인증서는 일치했다.
- 23번에는 없던 WorkManager 2.7.0과 Room 2.2.5가 24번에 포함됐다. R8 처리 후 DEX에 `WorkDatabase_Impl` 클래스만 남고 Room이 리플렉션으로 호출할 기본 생성자가 없어 JS 실행 전에 종료됐다. `plugins/withAndroidAds.js`에서 해당 클래스와 인자 없는 생성자를 보존한다. 25번 DEX에서 public 생성자를 확인했다.
- [수정 610937d](https://github.com/Woobin96/DAYS/commit/610937d320811b2dcf5fa2dd208cf616cfdcded3) · [EAS Preview 1회 완료](https://expo.dev/accounts/qwesadasd/projects/days/builds/f5d29eeb-a275-4650-ba03-fe4fc449d6ab) · `dist/DAYS-0.4.0-preview-25.apk` · SHA-256 `6e4c2d93846302a6612b53eeea3f82774f42bbebf3b53ac490852ee27f099f39`.
- **P** · 별도 Android prebuild, 규칙 중복 방지, typecheck, 자동화 189/189, diff 검사. 실제 APK의 ZIP CRC, 16KB 정렬, 동일 서명 인증서, 패키지, App ID `ca-app-pub-4361477337885002~8578373607`, FCM 메타데이터, 위젯 수신기 8개, 데모 단위 두 개 확인. 기존 SDK와 R8, 테스트 모드, UMP 차단 정책 유지.

| TC | 결과 | 실기기 검증 범위 |
|---|---|---|
| CR-001 | P | COLD 두 번, 로그인된 HOME 표시. 검사 중 신규 DAYS 크래시 0건 |
| CR-002 | P | WARM 및 HOT 복귀, HOME 표시 |
| CR-003 | P | 기존 24 위에 25를 adb install -r로 업데이트. 최초 설치 시각과 앱 UID 유지 |
| CR-004 | P | 기존 로그인 세션 유지 |
| CR-005 | N/T | 기존 세션 보호를 위해 로그아웃하지 않음 |
| CR-006 | N/T | 사용자 지정 온라인 검사만 진행 |
| CR-007 | N/T | UMP에서 차단되어 SDK 초기화까지 도달하지 않음. 모의 실패 처리 P |
| CR-008 | P | UMP 오류 시 SDK idle, 요청 불가, 최근 로드 없음. 앱 사용 가능 |
| CR-009 | F | HOME 하단 테스트 배너 미표시. UMP 차단 |
| CR-010 | N/T | 대표 제외 3장 미만으로 배너 대상이 아님. 테스트용 데이터 추가 안 함 |
| CR-011 | F | MY 하단 테스트 네이티브 광고 미표시. UMP 차단 |
| CR-012 | N/T | 실제 푸시 발송·수신 미검증 |
| CR-013 | P | 기존 로그인, 루틴, 디데이, 일정 표시 표본 확인. 삭제·초기화 없음 |
| CR-014 | N/T | GNB 다섯 탭 이동, Developer Mode 진입·종료와 HOME 복귀 P. 전체 기능·위젯·동기화 회귀는 미실행 |

두 콜드 스타트 모두 UMP가 `Publisher misconfiguration ... no form(s) configured for the input app ID`를 반환했다. Developer Mode 오류는 `consent-update-failed`였다. AdMob에서 해당 Android 앱의 개인정보 보호 메시지 설정과 게시 상태를 확인한 뒤 요청 허용 상태에서 데모 광고 세 위치를 재검증해야 한다. 동의 차단을 우회하거나 운영 설정을 변경하지 않았다.

### 2027-01-03 · 0.4.0(24) 초기 조사 기록 — 기기 연결 전

- 0.3.1(23) `1b7ea13`부터 광고 적용 `4922fb6`, 문서 포함 `15f5d2d`까지 비교했다. 사용자가 검은 화면 뒤 HOME 진입 전 종료를 보고했다. ADB 연결 0대로 크래시 로그를 확보하지 못했다. 원인 미확정으로 앱 코드, 빌드 설정, 서명과 버전은 유지했고 재빌드하지 않았다.
- 다운로드한 `0.4.0.apk`의 SHA-256은 위 Preview APK와 일치했다. 최종 바이너리 Manifest에서 `com.woobin96.days`의 `com.google.android.gms.ads.APPLICATION_ID`는 `ca-app-pub-4361477337885002~8578373607` 한 건이다. 두 APK 모두 DEX에 누락된 Manifest 공급자 클래스와 중복 클래스가 0개다. 24에서 MobileAdsInitProvider가 추가됐고 FirebaseInitProvider와 FCM 서비스는 유지됐다.
- Expo 58.1.5, RN 0.88.2, react-native-google-mobile-ads 17.6.1의 Android 자동 연결 결과에 ReactNativeGoogleMobileAdsPackage가 있다. APK의 libappmodules.so에서 RNGoogleMobileAdsSpec과 모듈 이름을 확인했다. 실제 기기의 모듈 등록과 초기화 성공 여부는 N/T다.
- **P** · `npm run typecheck`, `npm test` 188/188, `git diff --check`. 빌드 전 `npm test`에서 Preview 환경의 App ID, 배너·네이티브 단위 ID와 Expo 플러그인이 생성한 Android Manifest의 단일 App ID를 검사한다. EAS 빌드 자체에 차단 절차를 추가하지 않았다.

| TC | Android | 근거와 별도 모의 검증 |
|---|---|---|
| CR-001 | F | 사용자 보고 기준 시작 중단. 직접 재현 N/T, 프로세스 상태 미확인 |
| CR-002~006 | N/T | 웜 스타트, 업데이트 설치, 로그인·로그아웃, 오프라인 실행 |
| CR-007 | N/T | 모의 P · React DOM에서 모듈 누락 및 SDK 초기화 실패 시 Provider 자식 유지, 광고 슬롯 0건 |
| CR-008 | N/T | 모의 P · UMP 갱신 실패 시 SDK 초기화와 광고 슬롯 0건 |
| CR-009~011 | N/T | HOME·D-Day 배너, MY 네이티브 광고 실표시. 테스트 모드와 데모 ID만 정적 확인 |
| CR-012~014 | N/T | 푸시 수신, 기존 데이터 유지, 주요 기능 실기기 회귀 |

다음 증거는 재현 시각과 `com.woobin96.days`의 예외 블록이다. Android 버그 신고 또는 `adb logcat -b crash -d`에서 FATAL EXCEPTION, Process, Caused by와 관련 스택을 확인한다. 전체 보고서, 계정 정보, 토큰은 공유하거나 커밋하지 않는다.

### 기기 검증 순서

1. 기존 설치본의 패키지·인증서와 버전 코드를 확인한다. 일치하고 더 높은 코드인 경우에만 덮어 설치한다. 앱 삭제나 데이터 초기화는 하지 않는다.
2. 테스트 계정으로 로그인해 Intro 및 설정 화면을 벗어난 뒤 HOME 하단을 확인한다. 로고 10회로 SDK·테스트 모드·동의·최근 결과를 확인한다. 데모 광고를 확인하고 운영 소재는 클릭하지 않는다.
3. Hero 제외 2→3→4장으로 바꾸고 정렬, 검색, 필터, 그리드와 순서 편집을 반복한다. MY 하단의 필수 자산과 광고 구분, 계정 동작 간격을 확인한다. 기기 크기·테마·접근성·네트워크를 바꿔 반복한다.
4. UMP 설정 지역에서 허용·거부 및 MY 선택 변경을 확인한다. 모의 제거 후 뒤로 가기로 세 화면의 광고·여백·요청이 사라지는지 확인하고 개발자 모드 종료 및 로그아웃 후 상태를 대조한다. 실계정 정보나 원본 오류, 광고 기기 식별자는 기록하지 않는다.

## 운영 전환 조건과 미해결 항목

- 운영자가 결제 프로필, Play Store 등록 및 AdMob 스토어 연결, 개발자 사이트와 app-ads.txt 게시·검증, 앱 준비 상태 심사를 확인한다. 결제 프로필 완료 여부는 이번 작업에서 확인하지 않았다.
- UMP 개인정보 메시지와 지역별 요구 사항, 정책 문구, Play 데이터 보안 양식·광고 포함 표시, 기기 QA를 완료한다. 필요한 경우 Ad Inspector용 테스트 기기를 운영자가 등록한다.
- 위 조건을 충족하고 운영자가 따로 승인한 뒤 운영 전용 ID 선택 경로와 빌드 구분을 별도 변경하고 검증한다. 플래그 변경만으로는 이 커밋에서 운영 광고가 켜지지 않는다.

## 변경 파일

| 범위 | 경로 |
| --- | --- |
| 네이티브·의존성·환경 | `.env.example`, `app.config.ts`, `eas.json`, `package.json`, `package-lock.json`, `react-native.config.js`, `plugins/withAndroidAds.js` |
| 구성과 모달 | `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, `src/components/Motion.tsx` |
| 광고 | `src/features/ads/`의 `Provider.tsx`, `Banner.tsx`, `Native.tsx`, `Consent.ts`, `Diagnostics.tsx`, `policy.ts`, `config.ts`, `resource.ts`, `sdk.android.ts`, `sdk.ts` |
| 화면과 버전 | `src/features/today/Screen.tsx`, `src/features/dday/Screen.tsx`, `src/features/account/Screen.tsx`, `src/features/developer/Mode.tsx`, `src/services/account/licenses.json`, `src/services/account/updates.ts` |
| 테스트와 근거 | `tests/ads.test.mjs`, `docs/ADMOB_MONETIZATION.md`, `docs/admob/`의 `home.png`, `home-lower.png`, `dday.png`, `my.png`, `diagnostics.png` |
