# 변경 이력

## 0.3.0 · 기념일 자동 알림과 FRIENDS 푸시

- D-Day 개별 알림 편집을 없애고 MY 공통 시간에 일반 당일, 생일, 100일 단위와 주년을 계산한다. 기존 명시적 OFF는 유지한다.
- 수신자별 해금과 선택을 확인한 후 기존 PNG와 유형별 이모지를 발송한다. 개발자 모드에 6종 테스트와 가린 전송 정보를 추가했다.
- Android versionCode 22, iOS 빌드 번호 20. [운영 차이와 QA 43건](SMART_NOTIFICATIONS.md)

## 0.2.10 · 저장 결과와 개발자 도구

- 일정, D-Day, 할 일, 루틴, 공유 기록, FRIENDS와 설정의 저장 결과를 공통 Toast로 안내한다. 알림 규칙만 저장에 실패하면 별도로 알린다.
- MY에서 앱 버전과 업데이트 내역은 유지하고 빌드 정보와 서버 푸시 진단을 세션 전용 Developer Mode로 이동했다. [변경 화면과 검증](release-polish/README.md)
- Android versionCode 21, iOS 빌드 번호 19. 이번 검증은 Metro 번들까지 진행했다.

## 0.2.9 · Calendar

- 월간 달력의 바깥 테두리를 없애고 주와 날짜 구분선의 농도를 다르게 적용했다. 오늘과 선택한 날을 구분하고 일정 색상과 제목을 정리했다.
- 이전·다음 달의 날짜와 일정은 25%로 표시한다. 월을 넘는 일정은 당월 구간을 선명하게 유지한다. [화면 비교 및 검증](calendar-refinement/README.md)
- Android versionCode 20. iOS 빌드 번호는 유지했다.

## 0.2.8 · Calendar와 FRIENDS 알림

- [Soft Fade](intro/README.md)에서 로고와 DAYS 글자가 400ms 동안 함께 나타난다. 앱이 먼저 준비되면 곧바로 전환하고 푸시로 열 때는 모션을 생략한다.
- 월간 그리드와 일정 간격을 조정하고 우측 상단에 다중 필터와 표시 설정을 모았다. [화면 비교](calendar-friends/calendar.md)
- 기존 서버 푸시에 수신자별 선택 이미지와 MY 표시 설정을 추가했다. Android Large Icon과 iOS 서비스 확장용 PNG 12종을 준비했다.
- Android 19, iOS 18. 운영 DB·정적 리소스·함수·네이티브 배포 전 단계. [적용 절차와 검증](calendar-friends/README.md)

## 0.2.7 · DAYS — A Better Everyday

- 홈에서 다음 일정과 선택한 날의 시간표를 먼저 확인한다. 하단 내비게이션과 상단 추가 동작을 고정하고 넓은 홈, MY, OUR DAYS에 두 열을 적용했다.
- 캘린더는 현재 기간과 선택한 출처에 한해 제목·장소·메모를 검색한다. 일정 상세, 통합 선택기, 편집과 삭제 확인 화면을 정돈했다.
- 디데이의 대표 표시와 목록을 분리했다. To-Do의 완료·취소, 루틴 주간 진행, FRIENDS 선택과 출석, MY의 설정 그룹과 알림함을 개편했다.
- Android 18, iOS 17. 네이티브 빌드 전 단계. [화면 비교와 검증 범위](redesign/README.md)

## 0.2.6 · DAY SPLIT

- 콜드 스타트 시 로고가 회전하고 점이 세 번 튀는 시그니처 인트로를 도입했다. [구동 순서와 이전 빌드](intro/README.md)

## 0.2.5 · 통합 날짜와 시간 선택

- 연월, 기간, 12·24시간제와 1분 간격 시간 선택을 통합했다.

## 0.2.4 · 일정과 알림 안정화

- 계정 변경 시 이전 기기 등록 요청을 중단하고 일정 조회 오류, 잘못된 날짜와 루틴 기록 처리를 개선했다.

## 0.2.3 · Calendar Plus

- 월간·주간·일간·목록 보기와 기간 일정 배치, 주 시작 요일과 월간 표시 간격을 제공한다.

## 0.2.2 · 서버 푸시 진단

- 기기 등록 상태와 알림 권한 확인, 등록 복구와 시험 알림 진입점을 MY에 추가했다.

## 0.2.1 · DAYS ROUTINE

- 홈에서 오늘의 습관을 확인하고 Task의 ROUTINE에서 매일, 평일, 주말, 지정 요일별 목표와 수행 시간을 설정할 수 있다. 횟수 조절, 완료 취소, 지난 기록 수정, 중지, 보관, 복원을 지원한다.
- 월별 달성 기록, 연속·최장·누적 기록과 주간·월간 달성률을 추가했다. 첫 달성, 모두 완료, 7·14·30·100회 연속 달성에 DAYS FRIENDS가 반응한다.
- OUR DAYS에서는 각자 목표를 채우면 함께 달성한다. Android의 개인 루틴 위젯과 서버 알림에서 ROUTINE으로 이동할 수 있다.
- Android 버전 코드 12. 루틴 저장에 신규 SQL 적용이 필요하고, 알림은 기존 notifications 함수 재배포가 필요하다. [화면과 설정 순서, 검증 범위](routine/README.md)

## 0.2.0 · 날짜와 시간 선택 통합

- D-Day 기준일과 진행률 시작일, 할 일의 시작일·마감일·반복 종료일·마감 시간, 별도 알림 날짜와 시각, MY 알림 시간 및 방해 금지 시간을 선택형으로 변경했다. Calendar 연월 이동에도 연도와 월 선택을 적용했다.
- 기존 Calendar와 OUR DAYS 입력 화면이 같은 선택기를 사용한다. 선택 사항은 지울 수 있고, 취소하면 기존 날짜와 시간을 유지한다. 저장 형식, 일정 연동, 반복 규칙, 보상 및 알림 정책을 유지했다.
- MY의 업데이트 내역을 0.1.0부터 0.2.0까지 정리했다. Android versionCode는 11이다. 추가 SQL, 서버 배포, Firebase 설정 변경은 없다. [변경 전후와 검증 결과](picker/README.md)

## 0.1.9 · DAYS TOGETHER

- 개인·커플·수정 가능한 Google 일정에 달력과 24시간 선택기를 적용했다. 선택일과 기존 일정 길이를 반영하고 여러 날에 걸친 종일 일정과 반복 예외 처리를 개선했다.
- 두 계정 연결, MY DAYS와 OUR DAYS 전환, 공유 일정과 필터, 기념일, 공유 할 일, 버킷리스트, 사진 일기, 두 캐릭터와 Android 커플 위젯을 추가했다.
- 관계별 접근 제어와 알림 대상 확인을 추가했다. 공유 기능은 [별도 서버 적용 및 검증](together/README.md)이 필요하다.

## 0.1.8 · DAY SPLIT

앱 아이콘, 시작 화면, 알림 아이콘과 웹 브랜드 이미지를 DAY SPLIT으로 통일했다. [브랜드 기록](day-split/README.md)

## 0.1.7 · 알림 V2와 출석

기기 알림 권한 및 등록 흐름, 발송 직전 일정 내용 확인과 중복 방지를 개선했다. 서버에서 확인한 출석으로 친구를 모으고 계정별 첫 친구 선택을 보호한다. [알림 V2](notification-v2/README.md)

## 0.1.6 · DAYS FRIENDS와 하단 내비게이션

캐릭터와 첫 선택 안내, 할 일 완료로 만나는 비밀 친구, 위젯 테마를 추가했다. 하단 탭과 추가 버튼의 위치를 조정했다. Android 위젯 크기와 미리보기, 월간 위젯의 일정 막대 및 선택일 표시를 개선했다.

## 0.1.5 · Phase 09-02~07 Android 위젯

계정별 공통 스냅샷, 앱과 Kotlin 간 브리지 및 홈 화면 위젯 5종을 추가했다. 기존 0.1.4 날짜 위젯과 서명 키를 재사용한다. [통합 구현 및 제한](WIDGET_INTEGRATION.md)

## 0.1.4 · Phase 09-01 Android 위젯 기반

- 기존 Expo 프로젝트에 Android 위젯 등록과 리소스 생성을 담당하는 Config Plugin을 추가했다. Kotlin 날짜 위젯은 서울 기준 오늘과 요일을 표시하고 앱 루트를 연다.
- 기존 앱과 구분하기 위해 versionCode를 5로 변경했다. SQL, Edge Function, 인증, 알림, Google Calendar 및 EAS 설정 변경은 없다. [다음 단계](DEVELOPMENT_PLAN.md)에서 개인 데이터 연결을 다룬다.

## 2026-12-19 · 0.1.3 · 디데이 삭제 확인

- Google에 연결한 디데이를 삭제하면 대상 ID의 최신 삭제 요청을 기다린다. 삭제 확인이 남으면 디데이 목록이 비어도 재시도할 수 있다.
- Google 일정과 반복 회차를 재확인한 뒤 매핑을 정리한다. 기존 google-calendar 함수만 갱신하며 추가 SQL은 없다.

## 2026-12-19 · 0.1.2 · 알림 설정 및 실연동

- Phase 07 배포본과 구분하도록 Android 버전 코드를 3으로 올렸다. 반복 알림, 사용자별 기본 시간과 방해 금지 시간 조정, 권한 복구, 기기 및 서버 테스트를 추가했다.
- 기존 notifications 함수에 본인 기기 전용 테스트 경로를 추가했다. [서버 적용 순서와 실기기 확인](NOTIFICATION_SETUP.md)을 참고한다.

## 2026-12-18 · D-Day Google Calendar 동기화

- 디데이 종일 일정과 연간 반복 생성·변경·삭제, 매핑 및 실패 재시도, Google 사본 중복 표시 방지를 추가했다. [적용 순서](GOOGLE_CALENDAR_SETUP.md#dday-sync)를 따른다.

## 2026-12-17 · Phase 08

- Today 알림 센터, MY 설정과 Calendar·Google·D-Day·Task 알림 규칙을 추가했다. 기존 다섯 탭을 유지한다.
- Expo Notifications, 기기별 예약·푸시 전환, 알림 링크, Supabase RLS 마이그레이션과 서버 발송 함수를 추가했다.
- [배포 가이드](NOTIFICATION_SETUP.md)를 따른다. 기존 Phase 07 APK에는 포함되지 않으며 새 APK와 서버는 아직 배포하지 않았다.

## 0.1.1 · Calendar와 하단 버튼

Google Calendar 연동과 함께 하단 추가 버튼 주변에서 스크롤이 차단되던 문제를 수정했다.

## 2026-12-16 · Phase 07

Google Calendar 전용 OAuth, 선택 동기화와 캐시, Today·Calendar·MY 통합, 조건부 원본 편집, 개인 일정 내보내기, 연결 해제와 탈퇴 정리를 추가했다. 고지 문서를 draft-2026.12.16-gc로 갱신했다. [새 SQL과 세 함수 배포](GOOGLE_CALENDAR_SETUP.md) 및 expo-network 설치본 재빌드가 필요하다. 실서버·APK 검증은 남아 있다.

## 2026-12-16 · Phase 06

MY에 프로필·테마·시작 탭·햅틱·Calendar 환경설정, 버전별 문서 초안과 읽음 기록, 개인 데이터 조회 및 JSON·CSV 저장, 재인증 후 계정 삭제를 추가했다. 서버 함수와 [새 SQL 배포 절차](MY_SETUP.md)를 분리했다. expo-application 58.1.2, expo-file-system 58.0.18, expo-haptics 58.0.8, expo-sharing 58.0.24를 직접 의존성으로 지정했다. 설치 앱 재빌드가 필요하다.

## 2026-12-16 · Phase 05

Task 탭에 등록·조회·수정·삭제, 완료와 실행 취소, 한 단계 체크리스트, 반복 회차, 목록 이동, 검색·필터·정렬 및 진행률을 구현했다. Today 빠른 추가와 Calendar 마감일 표시가 같은 할 일을 사용한다. [신규 마이그레이션과 읽기 전용 확인 절차](TASK_DATA_MODEL.md)를 추가했다. 기존 인증·디데이 SQL과 의존성은 유지했다. 테스트 30건 및 3개 플랫폼 번들 확인. 실제 서비스 적용과 APK 검증은 남아 있다.

## Phase 04 · 2026-12-16

디데이 CRUD·복제·대표·고정, 연례와 자동 기념일, 사진·색·아이콘, 사용자 순서와 보기 설정을 추가했다. Today 대표·빠른 추가와 Calendar 발생일을 연결했다. 새 DB 및 Storage 정책은 202612160001_dday.sql로 분리했다. 기존 앱 버전은 유지한다.

## Phase 03 · 작업 중

개인 일정 저장소, 월간 보기, CRUD와 Today 조회를 연결했다. 전용 주간·일간·목록 보기와 반복 전개는 미완성이다.

## Phase 02 · 2026-12-15

Today 대시보드에 시간대별 인사, 주간 선택과 이동, 대표 카드, 타임라인, 할 일 완료율, 다음 7일 일정, 빠른 추가 메뉴를 구현했다. Calendar에 선택 날짜를 전달하고 프로필을 MY와 연결했다. 공통 모델, 날짜 도구, 조회 계약과 Today 테스트 7건을 추가했다.

기존 패키지와 앱 버전 0.1.0을 유지했다. 예시 데이터와 체크 전환은 개발용 Preview에 한정한다. 실제 일정·디데이·할 일 저장과 외부 연동은 후속 범위다.

## Phase 01 · 2026-12-15

앱 표기 버전은 0.1.0을 유지했다. 시작 화면, Google 및 이메일 인증, 재전송, 복구 세션, MY 계정과 로그아웃, 보호 라우트, 프로필 및 RLS 마이그레이션을 추가했다. 개발용 Preview는 외부 설정이 없는 환경에서 제공한다.

@supabase/supabase-js 2.120.0, expo-secure-store 58.0.4, expo-web-browser 58.1.0, expo-crypto 58.0.9, react-native-url-polyfill 4.0.0을 설치했다. Chrome 모의 응답과 로컬 PostgreSQL 호환 환경에서 검증했다. 실제 Supabase 적용, Google 로그인, 메일 발송 및 네이티브 기기 검증은 남아 있다.

## 0.1.0 · 2026-12-15

Phase 00 프로젝트 생성. 개발용 Preview, 5개 탭, 로컬 테마, 브랜드 리소스, 날짜 표시, 서비스 계약 및 QA 문서를 추가했다.

- expo 58.1.3, expo-router 58.1.0, expo-constants 58.0.16, expo-font 58.0.12, expo-linking 58.0.17
- expo-splash-screen 58.0.15, expo-status-bar 58.0.6, expo-system-ui 58.0.7, @expo/metro-runtime 58.0.19, @expo/vector-icons 15.1.1
- react 및 react-dom 19.3.0, react-native 0.88.2, react-native-web 0.21.4
- react-native-reanimated 4.7.1, react-native-worklets 0.13.0, react-native-safe-area-context 5.11.1, react-native-screens 4.31.0, @react-native-async-storage/async-storage 2.2.0
- typescript 6.0.3, @types/react 19.3.4
