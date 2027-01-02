# DAYS 0.3.1 · HOME 화면 비교와 검증

기준은 `main`의 `355090a`(0.3.0)이며 작업 브랜치는 `feature/days-home-refinement`다. 앱 버전은 0.3.1, Android versionCode는 23, iOS buildNumber는 21로 올렸다. 패키지와 잠금 파일에서 의존성은 변경하지 않았다.

## 수정 전후

Chrome에서 Expo Web 개발용 Preview를 열고 서울 2027년 1월 2일 14시 30분으로 시계를 고정했다. 같은 기본 예시와 시스템 테마, 모션 줄이기를 사용했다. 첫 번째 쌍에서는 양쪽 모두 MY에서 모모를 선택했다. Preview에는 계정 출석이나 루틴 수행 기록이 없다.

| 0.3.0 | 0.3.1 |
| --- | --- |
| ![기존 날짜와 FRIENDS](before-friends.png) | ![개선한 날짜, FRIENDS, 요약과 다음 일정](after-friends.png) |
| ![기존 다크 모드](before-dark.png) | ![개선한 다크 모드](after-dark.png) |
| ![기존 화면 맨 아래](before-lower.png) | ![개선한 체크리스트, 루틴 안내, D-Day와 다가오는 일정](after-main-lower.png) |

390×844에서 캐릭터를 선택하기 전 같은 스크롤 영역의 표시 높이는 757px이었다. 전체 콘텐츠 높이는 1,589px에서 1,483px로 106px(6.7%) 줄었다. 사용자가 핵심 정보를 파악하기까지 걸린 시간은 측정하지 않았다.

| 320px 화면 | 다른 주의 1월 6일 선택 |
| --- | --- |
| ![좁은 화면](layout-320.png) | ![실제 오늘 요약과 선택한 날짜의 여러 날 일정](otherweek.png) |

![1024px에서 주간 달력과 다음 일정, 타임라인과 체크리스트의 두 열 배치](layout-1024.png)

## 검증 결과

P는 표에 적힌 환경에서 통과, F는 실패, N/T는 미실행이다. 웹과 모의 테스트 결과로 실기기 검증을 대신하지 않았다.

| 구분 | 결과 | 확인한 내용 |
| --- | --- | --- |
| TypeScript | P | `npm run typecheck` 오류 없음 |
| 자동 테스트 | P | `npm test` 기존 175개와 HOME 6개 통과, 실패·건너뜀 0개 |
| Lint | P | 저장소에 lint 스크립트가 없어 임시 설치한 ESLint 9, @eslint/js 9 recommended, @typescript-eslint/parser 8로 app, src, tests, supabase/functions, app.config.ts 검사. 기존 0.2.2 QA와 같이 no-undef, no-unused-vars, no-redeclare, no-dupe-class-members 제외, 빈 catch 허용. 오류·경고 0건 |
| Expo | F | `npx expo install --check`는 기준 브랜치와 같은 권장 패치 차이 5개를 보고했다. expo 58.1.4→58.1.5, expo-linking 58.0.17→58.0.18, expo-router 58.1.1→58.1.2, expo-sharing 58.0.24→58.0.25, expo-splash-screen 58.0.15→58.0.16 |
| 번들 | P | 환경 파일을 제외하고 `expo export --platform all` 실행. Android·iOS Hermes와 Web 번들 생성. 로컬 배포용 Web 첫 화면은 로그인으로 제한되고 Preview 진입과 HOME 예시가 보이지 않음 |
| 설치형 앱 | N/T | APK·AAB·IPA 빌드 및 실기기 설치 미실행. EAS와 운영 배포 미사용 |

### 화면 및 동작

| 항목 | Chrome 개발용 Preview 또는 자동 테스트 | 실제 계정·실기기 |
| --- | --- | --- |
| 진입, 날짜, 인사, 자정 | P · 낮·저녁·밤을 확인하고 서울 자정 직후 탭 복귀 시 1월 3일로 변경, 일정 3→1 확인. 인사 구간과 서울 자정 단위 검사 | N/T · 장시간 전경 유지, 백그라운드 복귀 |
| FRIENDS와 출석 | P · MY에서 모모 선택 후 HOME 터치. Preview 출석 숨김 | N/T · 출석 대기·실패·누적, 해금, 계정별 설정 |
| 요약과 이동 | P · 일정 3개, 미완료 2개, 로그인 필요. 일정·To-Do·루틴 관리로 각각 이동하고 Home 복귀 | N/T · 실계정 수치 대조 |
| 주간 달력 | P · 날짜 선택, 이전·다음 주, 연말 경계, 마우스 수평 드래그, 오늘 복귀, 일정 점과 기념일 마름모, 다른 주에서도 오늘 요약 유지 | N/T · 물리 터치 제스처 |
| 다음 일정 | P · 19시 시작, 20시 종료, 개인, Calendar 진입. 다른 날짜 및 19시 5분에 다음 일정 숨김 | N/T · 실계정 긴 제목 및 Google 상세 |
| 타임라인 | P · 종일, 종료, 진행 중, 1월 5~6일 다일 일정, 빈 날짜. Google 색 우선과 사용자 색은 양쪽 테마 단위 검사 | N/T · Google 실연동, 공유 일정 |
| 할 일 | P · 책 읽기 완료와 취소로 미완료 2→1→2. 오늘 마감 기준 및 기존 반복 테스트 통과 | N/T · 서버 저장 오류와 재연결 복구 |
| 루틴 | P · 미예정·0%·에러·로그인 필요 구분, 공동 부분 달성 75% 단위 검사, 기존 기록·저장 모의 테스트 | N/T · 실제 수행·취소 및 210ms 진행 막대의 기기별 재생 |
| 대표 D-Day, 다가오는 일정 | P · 제주 여행 D-3과 날짜, 사용자 배경색, 다가오는 3건 표시. 빈 대표 선택과 7일 범위는 기존 단위 검사 | N/T · 대표 미설정 화면 및 비공개 사진 로드 |
| 헤더와 모드 | P · 빠른 추가 3개 메뉴, 알림함과 MY 열기 | N/T · 읽지 않은 알림, 실제 프로필 사진, MY DAYS와 OUR DAYS 전환 |
| 로딩·실패·네트워크·계정 | P · 요약 로딩과 실패 값 단위 검사, 브라우저 오프라인에서 메모리 예시 주간 이동. 기존 계정 분리 단위 검사 | N/T · 실데이터 로딩, 네트워크 실패, 계정 전환 후 화면 잔존 |
| 반응형과 접근성 | P · 280·320·390·768·1024px 폭 전환, 밝은·어두운 테마, 모션 줄이기 환경, 버튼과 텍스트 가로 넘침 검사 | N/T · Fold 접힘·펼침, Android·iPhone·Tablet 회전, 시스템 글자 확대와 보조공학 |
| GNB·푸시·Intro | P · 탭 복귀 및 마지막 일정과 GNB 간격 확인. 기존 탭 표시·리플 방지·알림·Intro 테스트 통과 | N/T · Liquid 전환, 햅틱, 실기기 푸시 수신과 콜드 스타트 |

주간 날짜는 7개 동일 너비로 전체 가용 폭을 쓴다. 가용 폭 336dp 미만에서는 날짜 한 칸의 너비가 48dp보다 작아진다. 높이는 48dp 이상이며, 헤더·주 이동·오늘 복귀·체크박스에는 48dp 터치 영역을 유지했다.

## 변경 범위

- `src/features/today/`의 Screen, Controls, Week, Sections, FeaturedCard, useTodayDashboard를 수정하고 Summary와 presentation을 추가했다. 오늘과 선택일을 분리하고, 오늘 선택 시 요약과 체크리스트가 같은 결과를 사용한다.
- `src/features/task/Rows.tsx`, `src/features/routine/Card.tsx`, `src/features/dday/Card.tsx`에서 HOME 표시 옵션을 사용한다. 다른 탭의 기본 표시와 완료·상세·저장 동작은 기존 경로를 유지한다.
- `app.config.ts`, `package.json`, `package-lock.json`, `src/services/account/updates.ts`에 버전과 내역을 반영했다.
- `tests/home-refinement.test.mjs`, [Today 사양](../TODAY_SPEC.md), 이 문서와 9개 캡처에 검증 근거를 남겼다.
- GNB, Safe Area, OUR DAYS 화면, Calendar 월간 UI, 인증, 서버, 알림, 위젯, FRIENDS 이미지와 출석 로직, 일정·할 일·루틴·디데이 계산은 수정하지 않았다.
