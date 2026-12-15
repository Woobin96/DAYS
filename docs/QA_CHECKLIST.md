# Phase 00 QA · 2026-12-15

Windows, Node 24.24.0, npm 11.6.2, Chrome 개발 서버 기준이다. Web 통과는 네이티브 동작을 포함하지 않는다.

|ID|확인 항목|결과|
|---|---|---|
|TC-001|새 브라우저 컨텍스트 최초 진입|Web 통과|
|TC-002|Splash 로고 노출과 해제|미검증, 실제 노출 시간 및 네이티브 확인 필요|
|TC-003|Preview 버튼으로 진입|Web 통과|
|TC-004|Today / 및 오늘의 일정|Web 통과|
|TC-005|Calendar /calendar|Web 통과|
|TC-006|D-Day /dday|Web 통과|
|TC-007|Task /task|Web 통과|
|TC-008|MY /my|Web 통과|
|TC-009|선택 탭 primary 색|Web 통과|
|TC-010|세 가지 폭에서 5개 탭 순차 전환|Web 통과|
|TC-011|다크 선택 및 GNB 색|Web 통과|
|TC-012|라이트 선택 및 GNB 색|Web 통과|
|TC-013|시스템 모드에서 브라우저 dark → light|Web 통과|
|TC-014|다크 선택 후 페이지 재로드 및 재진입|Web 통과, 네이티브 재시작 미검증|
|TC-015|공통 UI|부분 통과, Today와 Preview 및 테마 컨트롤 확인. 미사용 컴포넌트 미검증|
|TC-016|잘림과 겹침|부분 통과, 320·390·1280px에서 문서 가로 넘침 없음. 375px Today 육안 확인. 전체 화면 확대·기기별 겹침 미검증|
|TC-017|MY 앱 버전 0.1.0|Web 통과|
|TC-018|npm run web|통과|
|TC-019|Android 네이티브 빌드|미검증, 로컬 Android SDK와 JDK 미확인|
|TC-020|npm run typecheck|통과|
|TC-021|허위 데이터·연결·인증 표시 방지|코드 검토 및 Web 배포 번들 /, /my, /calendar → /login 확인. Preview 버튼 없음|

npm ci, Expo 의존성 검사, npm test 3건 및 expo export --platform all 통과. Android·iOS Hermes 번들과 Web 정적 산출물을 생성했다. APK/AAB, iOS 앱 빌드와 실기기·시뮬레이터 실행은 미검증이다.

## Phase 01 · 2026-12-15

Windows와 Chrome에서 개발 서버, 설정 없는 Web 배포 번들 및 별도의 모의 응답 Web 번들을 검사했다. 모의 검사는 실제 Supabase JS SDK 요청을 브라우저에서 가로채 고정 응답을 반환했다. 테스트용 설정은 빌드 프로세스에만 주입했다. 실제 Supabase 프로젝트와 Google 계정, 실메일 및 네이티브 인증은 전 항목 미검증이다.

|ID|검증 항목|결과와 범위|
|---|---|---|
|AUTH-001|최초 실행|Web 통과. 세션이 없을 때 로그인 진입|
|AUTH-002|Splash 초기화|부분 확인. 초기 화면 이동 확인, 순간 노출과 기기 시작 화면 미검증|
|AUTH-003|이메일 회원가입|Web 모의 통과. signup 요청 후 세션 없이 인증 안내 진입|
|AUTH-004|이메일 오류|Web 및 단위 통과. 빈 주소와 잘못된 형식|
|AUTH-005|비밀번호 불일치|Web 및 단위 통과. 제출 차단|
|AUTH-006|이메일 인증|Web 모의 통과. PKCE 코드 교환 후 Today 진입. 실제 재발송·수신 미검증|
|AUTH-007|이메일 로그인|Web 모의 통과. 프로필 조회 후 Today 진입|
|AUTH-008|잘못된 비밀번호|Web 모의 통과. 400 응답 안내|
|AUTH-009|Google 로그인|부분 확인. 모의 authorize의 S256과 코드 교환 확인. 실제 Google 세션 미검증|
|AUTH-010|Google 취소|Web 모의 access_denied 안내 확인. 네이티브 브라우저 취소 미검증|
|AUTH-011|연속 로그인|Web 모의 통과. 연속 클릭 2회에 추가 요청 1건|
|AUTH-012|재실행|Web 모의 새로고침 복원 통과. 프로세스 종료 후 네이티브 복원 미검증|
|AUTH-013|액세스 만료|Web 모의 통과. 만료 시각 변경 후 refresh_token 요청 확인|
|AUTH-014|인증 철회|Web 모의 통과. 사용자 조회 403에서 로그인 복귀|
|AUTH-015|네트워크 오류|Web 모의 503에서 재시도 화면 확인. 실제 통신 단절 미검증|
|AUTH-016|네트워크 복구|Web 모의 통과. 응답 복구 후 저장 세션으로 재시도|
|AUTH-017|비밀번호 변경|Web 모의 통과. 복구 요청, 전용 코드 교환, 비밀번호 갱신, 전역 로그아웃 호출|
|AUTH-018|만료 링크|부분 확인. 검증값 없는 링크 거부와 오류 안내, 실제 만료 미검증|
|AUTH-019|로그아웃|Web 모의 통과. MY 확인 창에서 로그아웃 후 로그인 표시|
|AUTH-020|로그아웃 후 뒤로가기|Web 모의 통과. 보호 화면 재진입 차단|
|AUTH-021|계정 전환|Web 모의 통과. 두 번째 계정의 닉네임 표시|
|AUTH-022|사용자 A/B RLS|로컬 PGlite 통과. 모의 auth 스키마에서 실제 SQL 실행, 기존·신규 사용자별 본인 조회와 수정, 생성일 변경·삭제·익명·철회 세션 차단 확인. 원격 적용 미검증|
|AUTH-023|주소 직접 입력|Web 배포본 통과. /, /calendar, /dday, /task, /my 모두 /login 이동|
|AUTH-024|Release Preview|Web 배포본 통과. 미설정 상태에도 Preview 버튼 없음|
|AUTH-025|Theme|Web 통과. 다크·라이트·시스템 전환과 복원, Preview 종료 후 로그인 라이트 색상 확인|
|AUTH-026|소프트 키보드|미검증. Android 매니페스트 adjustResize 설정 확인|
|AUTH-027|중복 콜백|단위 동시 요청 1회 처리 및 Web 모의 가입 코드 교환 1회 확인. OS 링크 중복 전달 미검증|
|AUTH-028|환경 변수 누락|Web 개발본 설정 안내와 배포본 준비 안내 확인|
|AUTH-029|GNB 회귀|Web 통과. 320·390·1280px에서 5탭 순서, 경로, 선택 색, 가로 넘침 확인|
|AUTH-030|타입과 빌드|타입 검사 및 3개 플랫폼 번들 통과. Android Prebuild 성공, APK 빌드는 Java 부재로 중단. iOS 앱 빌드 미검증|

의존성 재설치 및 Expo 호환성 검사 통과. npm test는 기존 3건과 신규 4건 모두 통과했다. 신규 검사는 입력, 오류 안내, 콜백, 유니코드 대용량 저장과 실패 복구를 다룬다. Web에서 비밀번호 표시 전환도 확인했다. 실제 연결 재검증은 [설정 안내](AUTH_SETUP.md)를 따른다.
