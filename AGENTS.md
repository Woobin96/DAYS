# DAYS 개발 규칙

- 작업 완료 시 검증 결과를 기록하고 요청 범위의 파일만 커밋한 뒤 https://github.com/Woobin96/DAYS.git 의 작업 브랜치에 push한다. 원격 이력을 강제로 덮어쓰지 않는다.
- Expo SDK 58, React Native, TypeScript strict, Router, Reanimated, Safe Area Context를 기준으로 한다. Expo 모듈은 expo install로 맞추고 잠금 파일을 함께 관리한다.
- app은 경로와 내비게이션, features는 화면과 기능, services는 서비스 계약, storage는 저장 접근을 맡는다. 공유 모델은 types에 둔다. 화면에서 외부 API나 플랫폼 저장소를 직접 호출하지 않는다.
- 공통 UI와 theme 토큰, Pretendard 폴백, 48dp 터치 영역을 유지한다. 한국어와 Asia/Seoul 기본값을 존중한다.
- 기존 탭 경로, Safe Area, 테마 복원 및 배포본 접근 차단을 보호한다. 변경 전후 영향을 받는 QA 항목과 회귀를 확인한다.
- 의존성 변경 시 npm ci 및 npx expo install --check, 매 변경 후 npm run typecheck와 npm test를 실행한다. 플랫폼 변경 시 번들과 실제 빌드를 구분해 기록한다.
- docs/DEVELOPMENT_PLAN.md에서 요청된 단계만 구현한다. 00은 화면 골격과 테마, 01은 인증이다. Preview를 세션으로 취급하지 않는다. 가짜 계정과 연결 상태를 표시하지 않는다.
- 푸시와 위젯은 같은 도메인 규칙과 인증된 링크 처리기를 공유한다. 계정 전환 시 토큰 등록, 예약 및 공유 스냅샷을 정리한다. 비밀 정보를 커밋하거나 위젯에 노출하지 않는다. 네이티브 변경은 재생성 가능한 플러그인과 모듈로 보존한다.
- 미구현 기능, 미실행 검증, 차단 사유를 명시한다. 설계와 실제 동작을 구별한다.
- 인증을 바꾸기 전 docs/AUTH_ARCHITECTURE.md와 docs/AUTH_SETUP.md를 읽는다. 일반 세션과 복구 세션, 개발 Preview를 분리하고 인증 확인 전 보호 데이터를 표시하지 않는다. 원본 인증 오류, 토큰, 콜백 쿼리와 비밀 키를 기록하지 않는다.
- 프로필 변경은 새 마이그레이션으로 관리하고 본인 접근 및 철회된 세션 차단 정책을 검증한다. 모의 응답, 로컬 SQL, 실제 Supabase와 Google 검증을 구분한다.
- Phase 02 Today는 docs/TODAY_SPEC.md의 읽기 전용 DashboardReader와 공통 날짜 규칙을 따른다. 실제 오늘과 선택일, 날짜 키와 시각을 구분하고 종일 종료일을 제외한다. 후속 기능에서 Today 전용 저장소와 디데이 계산을 중복 구현하지 않는다.
- Today 예시는 개발 Preview에서만 읽는다. 계정 변경 시 이전 결과를 제거하고 선택일, 자정, 계정 격리, GNB 복귀와 배포본 예시 노출 여부를 회귀 검사한다.
- Phase 04는 docs/DDAY_SPEC.md, DDAY_DATA_MODEL.md, DDAY_CALCULATION_POLICY.md를 먼저 읽는다. 날짜 계산은 services/dday/calculate.ts로 통일하고 events에 디데이를 복제하지 않는다. 대표·고정·Calendar 표시를 구별한다.
- 이미 적용된 SQL 파일은 변경하지 않는다. dday-images 비공개, 활성 세션 RLS, 고유 사진 경로, 이미지 정리와 복제 독립성을 보호한다. 서명 URL은 DB·로그·위젯에 넣지 않는다. DDAY-001~045와 기존 인증·일정 회귀 여부를 기록한다.
- Phase 05는 docs/TASK_SPEC.md, TASK_DATA_MODEL.md, TASK_RECURRENCE_POLICY.md를 따른다. Task·Today·Calendar는 같은 TaskProvider와 services/task를 사용한다. 사용자·원본·최초 발생일 키와 완료 기록, 목록 이동과 revision 검사를 유지한다. events에 복제하지 않는다. TASK-001~051과 인증·일정·디데이 회귀를 확인한다.
- Phase 06은 docs/MY_SETUP.md와 MY_PRIVACY.md를 따른다. 앱에 관리자 키를 넣지 않는다. 탈퇴 시험은 폐기 가능한 별도 테스트 계정만 사용하고 Storage 실패와 세션 차단을 검증한다. MY-001~040 결과를 구분해 기록한다. 문서 초안 읽음을 동의로 취급하지 않는다. 내보내기 범위는 명시된 필드와 사용자 검사를 유지한다. 직접 런타임 의존성 변경 시 node scripts/licenses.mjs로 고지 목록을 갱신한다.

- Phase 07은 docs/GOOGLE_CALENDAR.md와 GOOGLE_CALENDAR_SETUP.md를 먼저 읽는다. 로그인용 프로젝트와 Calendar 권한을 분리한다. 토큰·커서·교환 증명을 클라이언트 로그와 내보내기에 넣지 않는다. 활성 세션 RLS, 선택 범위, 잠금, ETag, 요청 ID, 끝 페이지 이후 커밋, 해제·탈퇴 시 원본 보존을 유지한다. 쓰기 검증은 별도 시험 캘린더만 사용한다. GC-001~054의 모의·실환경 결과를 구분한다.
- Phase 08은 docs/NOTIFICATION_SETUP.md를 따른다. 공통 plan.ts와 occurs.ts를 기기와 서버가 함께 사용한다. 기기별 로컬 예약과 서버 발송을 동시에 켜지 않는다. 서비스 키, 기기 토큰, 알림 본문을 로그에 남기지 않는다. Google 원본 리마인더를 수정하지 않는다. 위젯은 범위 밖이다.
- Phase 09는 docs/WIDGET_ARCHITECTURE.md와 docs/NATIVE_BUILD_GUIDE.md를 따른다. 위젯 원본은 plugins/days-widget에 둔다. 생성된 android를 직접 커밋하지 않는다. Expo Go 미리보기와 실제 런처 검증을 구분한다. 09-01은 날짜 표시와 앱 열기만 포함하며 계정 캐시, 공유 스냅샷과 데이터 위젯은 후속 단계다.
