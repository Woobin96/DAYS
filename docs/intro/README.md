# DAYS Soft Fade · 0.2.8

[Soft Fade 미리보기](soft-fade.gif) · 360×680, 60프레임, 1.2초. 아래 시간에는 리소스 로드와 앱 준비 대기가 포함되지 않는다. GIF의 마지막 장면은 브랜드 배경으로 사라진다. 네이티브 앱은 준비된 목적 화면으로 전환한다.

| 시간 | 표시 |
|---|---|
| 0~600ms | 기존 days-splash.png의 완성된 D 심벌과 점이 함께 나타난다. |
| 200~760ms | DAYS 글자가 제자리에서 나타난다. |
| 760~920ms | 완성된 상태를 유지한다. 앱 또는 경로가 준비되지 않으면 이 상태에서 기다린다. |
| 준비 후 280ms | 오버레이 전체가 사라진다. |

- 로고와 글자의 위치와 크기는 화면 크기에만 반응한다. 하나의 Reanimated 시간 값으로 투명도를 조절한다. 두 끝에서 속도가 0이 되는 곡선을 사용한다.
- 네이티브에서 런타임당 한 번 실행한다. 웹은 생략한다. 모션 줄이기 설정 시 정적인 완성본을 사용한다. 이미지 실패 시 글자만 표시하고 경로 확인 후 종료한다.
- 기존 Router, 테마, 세션, 알림과 위젯 링크 처리기는 그대로 둔다. 백그라운드 진입 후에는 완성본으로 복귀하고 취소된 콜백을 무시한다. 경로 확인 중에는 보호 화면이 보이지 않도록 오버레이를 유지한다.
- GIF 재생성은 Node 24 이상에서 오프라인 제작용 sharp 0.35와 @napi-rs/canvas를 준비하고 node scripts/intro-preview.cjs를 실행한다. 앱 런타임 의존성 변경은 없다.

## 검증 범위

| 검증 | 결과 |
|---|---|
| npm ci 및 npm run typecheck | P |
| npm test | P 152/152. 인트로 10개, Calendar, FRIENDS 알림, Liquid GNB 회귀 포함 |
| node tests/sql/notification-dispatch.mjs | P 모의 발송 및 중복 방지, 링크, 영수증 |
| Android 및 iOS Metro export | P 각 Hermes 번들 1개 |
| GIF 길이 및 대표 프레임 | P 60 × 20ms |
| 네이티브 콜드 스타트, 기기 접근성, 딥 링크, 실제 화면 전환 | N/T |
| APK, EAS, 운영 배포 | N/T |

---

다음은 이전 버전의 구현과 검증 기록이다. 현재 미리보기 스크립트는 Soft Fade를 생성한다.

# DAY SPLIT Turn & Bounce · 0.2.6

[3초 GIF 미리보기](turn-and-bounce.gif) · 360×680, 150프레임, 20ms 간격. 앱과 같은 motion.ts와 D PNG를 사용한 오프라인 투영이다. 마지막 200ms에는 앱 화면 대신 브랜드 배경으로 사라진다. 기기 녹화나 FPS 측정 자료로 사용할 수 없다.

## 구현

- app/_layout.tsx는 기존 ThemeProvider, SessionProvider, Gate와 Stack을 유지한 채 네이티브에서만 인트로를 위에 표시한다. SessionProvider는 오류 발생만 전달한다. 테마 복원, 인증, 프로필, 권한 요청, 링크 처리 순서를 바꾸지 않는다.
- 앱 준비는 기존 세션 게이트의 자식이 마운트된 시점, 경로 준비는 Router가 준비되고 /notification 경유 경로를 벗어난 뒤의 프레임이다. 실제 URL과 알림·위젯 목적지 처리는 기존 Router와 각 Host가 소유한다. 인트로는 링크를 따로 저장하거나 재발행하지 않는다. 각 화면의 비동기 데이터 조회 완료까지 기다리는 구조는 아니다.
- src/features/intro/DaysIntroAnimation.tsx는 프로세스 내 JS 런타임당 한 번 실행한다. 이미지 로드와 레이아웃 후 네이티브 스플래시를 내린다. 앱 아이콘은 유지하고 네이티브 시작 배경에는 투명 이미지를 지정했다. 웹은 인트로를 생략한다.
- machine.ts는 12개 상태와 단계별 실행 번호를 관리한다. SUSPENDED에서 복귀하면 READY_GATE로 이동한다. ACTIVE 여부는 AppState 이벤트와 게이트 진입 시 확인한다. 애니메이션 완료는 READY_GATE 진입으로 표현한다. 시간 제한은 준비 4.5초, 본 모션 4.5초, 종료 1초, 앱 초기화 35초로 분리했다. 초기화 실패·제한 시간 경과 시 기존 오류 또는 로딩 화면에 제어를 돌려준다. 개발 모드에서 PREPARE와 READY_GATE 경과 시간을 따로 출력한다.
- motion.ts는 화면 크기와 원본 days-symbol.svg의 좌표를 사용한다. react-native-svg가 설치돼 있지 않아 scripts/intro-assets.cjs로 원본에서 원을 제외한 D를 PNG로 내보내고 별도 원을 합성했다. 런타임 의존성 추가 없음. 오프라인 재생성에는 Node 24+, sharp 0.35, GIF 도구 scripts/intro-preview.cjs에는 @napi-rs/canvas도 필요하다.

| 기준 시간 | 모션 |
|---|---|
| 0–300ms | 86° 측면, 점 숨김 |
| 300–2150ms | Y축 회전과 포물선 3회 병렬 실행. 650/600/600ms, 높이 85/55/30%, 거리 45/35/20%. 두 트랙 완료 확인 |
| 2150–2250ms | D 0.98배, 점 1.12×0.88배 |
| 2250–2450ms | D 1.015배 반동 후 1배, 점 원위치 |
| 2450–2800ms | DAYS 8dp 상승과 페이드인 |
| 준비 완료 후 200ms | 오버레이 페이드아웃 |

완료 콜백 전달 시간, PREPARE와 READY_GATE 대기는 기준 3초에 포함하지 않는다. Reduce Motion에서는 정적인 완성본을 표시하고 짧게 종료한다.

## 검증 기록

기준 2f06cda의 Picker JSX 괄호 누락으로 TypeScript와 Android Metro 실패, 추가로 ScrollView 인스턴스 타입 오류 확인. 선행 커밋 3021d22에서 컴파일만 수정했다. 이후 Picker 추가 변경 없음. 사용자 데이터, 06시 푸시, 위젯, DB, Firebase와 서명 설정 변경 없음.

| 검증 | 결과 |
|---|---|
| npm.cmd run typecheck | P |
| node --test tests/intro.test.mjs | P 8/8 |
| npm.cmd test | P 139/139, 기존 131개 포함 |
| npx.cmd expo export --platform android | P Hermes 번들, intro-d.png 포함 |
| npx.cmd expo export --platform ios | P Hermes 번들 |
| GIF 메타데이터와 대표 프레임 확인 | P 150프레임 합계 3000ms |
| EAS Cloud Android preview, APK v2 서명·콘텐츠 다이제스트 | P |
| 네이티브 설치, 기기 재생 및 60FPS | N/T |

P는 해당 열에서 실행한 검사만 통과, F는 실패, N/A는 적용 대상 아님, N/T는 미실행이다. 물리 기기에서 확인하지 않은 항목은 전부 N/T다.

| 항목 | 단위 테스트 또는 수치 검사 | Android·iOS 실기기에서 남은 확인 |
|---|---|---|
| INTRO-001 | N/T | N/T 프로세스 종료 후 콜드 스타트 |
| INTRO-002~008 | P 각도·궤적·동시 진행·착지·반동·텍스트 값 | N/T 측면 가독성, 물리감과 부드러움 |
| INTRO-009 | N/T | N/T Android 12+ 및 iOS 스플래시 연결, 중복 로고와 깜빡임 |
| INTRO-010 | P 중단과 복귀 전이 | N/T 홈 복귀·탭·화면 이동 |
| INTRO-011~013 | N/T | N/T 로그인·로그아웃, 알림·위젯 목적지 |
| INTRO-014~016 | P 좌표·모션 생략·준비 대기 | N/T Fold·회전·태블릿, OS 접근성, 지연·복구 |
| INTRO-017~018 | P 기존 알림·Picker 단위 회귀 | N/T 실제 06시 수신과 Picker 조작 |
| FSM-001~007 | P 정상 순서, 두 트랙 순서 역전, 초기화 순서와 중단 | N/T 실제 콜백 시점과 복귀 |
| FSM-008~011 | P 크기별 좌표, 중복·이전 세대 무시, 타임아웃 이벤트 | N/T Fold 전환과 실제 타이머 |
| FSM-012~014 | P 오류·모션 감소·경로 대기 전이 | N/T 오류 UI, OS 설정, 링크 도착 |
| FSM-015 | N/T | N/T 언마운트 후 구독·리소스 정리 |
| FSM-016~017 | P 종료 중복 방지와 SVG 좌표 | N/T 스택 유지와 최종 렌더링 일치 |

## Android preview 빌드 결과

사용자 승인 후 `npx.cmd eas-cli build --platform android --profile preview` 실행. [EAS 빌드](https://expo.dev/accounts/qwesadasd/projects/days/builds/d5221875-55b1-43f1-8e09-90766237a7c1)가 커밋 `e47fd2d3a0483e35f7bfd8fbff1a0c90bf0d9715`에서 완료됐다. iOS는 Metro만 실행했다.

- `0.2.6_days.apk` · 106,743,381바이트 · com.woobin96.days · 0.2.6 (17)
- 파일 SHA-256 `3100741c5eb961ae01f66a293a9a24df4875fb74e2e1a7a0fd92c085c6690597`
- 인증서 SHA-256 `6e62e346015c975da3c126a286c64d50e494ba56b08c2404a248e5de0235de9b`
- 로컬에서 ZIP CRC, 바이너리 매니페스트, JS 번들 포함, APK v2 서명과 콘텐츠 다이제스트를 확인했다. Android SDK 및 apksigner는 사용하지 않았다.
- 직전 EAS preview 0.2.4 (15) 빌드 `5b3b7afe-b180-4bae-869d-36264dd1bde8`의 APK와 동일 인증서다. 저장소의 0.1.8 공개 배포본 인증서와는 다르다. 설치된 앱의 서명이 다르면 업데이트를 중지하고 기존 앱과 데이터를 유지한다. 실제 기기 업데이트 검증은 N/T다.
