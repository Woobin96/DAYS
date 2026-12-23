# 단계별 개발 계획

## DAYS FRIENDS

Phase 09 위젯 기반에서 9종 캐릭터 선택, 로컬 반응, 계정별 동기화와 위젯 정적 표시를 연결한다. [적용 절차](DAYS_FRIENDS.md)와 [기기 확인 항목](QA_CHECKLIST.md#days-friends)을 참고한다.

|단계|범위와 완료 기준|
|---|---|
|00|Preview, 테마 복원, 다섯 탭, 빈 상태와 확장 계약. QA 기록 참조|
|01|실제 인증, 세션 복구와 만료, 로그아웃 및 보호 경로 테스트. Preview와 분리|
|02|Today, 주간 이동, 읽기 전용 조회 계약, Preview 예시와 실제 계정 빈 상태|
|03|월 이동, 선택, 일정 조회·생성·수정·삭제·반복 및 변경 이벤트|
|04|디데이와 기념일 규칙, 대표 지정과 날짜 경계 테스트|
|05|할 일 생성, 완료, 저장 및 변경 이벤트|
|06|MY 프로필·기기 설정·내보내기·문서 고지와 탈퇴 처리|
|07|[Google Calendar](GOOGLE_CALENDAR.md) 별도 연결, 선택 동기화, 원본 편집과 해제|
|08|[알림 및 리마인더](NOTIFICATION_SETUP.md) 로컬 예약, 서버 푸시, 알림 센터. 실제 기기 수신 QA 별도|
|09|[Android 홈 화면 위젯](WIDGET_ARCHITECTURE.md). 현재 09-01 네이티브 기반과 Expo 연동까지|

Phase 01에서 연결 코드, 세션 보호, 계정 UI, 프로필 마이그레이션을 작성했다. 외부 프로젝트에 SQL을 적용하고 이메일·Google 실계정, 기기별 콜백과 세션 수명을 검증하는 작업이 남아 있다.

Phase 02의 화면 및 공통 조회 규칙과 Calendar 날짜 전달을 구현했다. Phase 03은 일정 저장 및 월간 보기를 연결했다. 주간·일간·목록과 반복 전개는 미완성이다. Phase 04는 디데이 관리와 Today·Calendar 연결 및 신규 SQL을 작성했다. 실제 서버 적용과 기기 검증은 남았다. Phase 05는 [할 일과 반복 체크리스트](TASK_SPEC.md), Today·Calendar 공유 저장소 및 [별도 SQL](TASK_DATA_MODEL.md)을 구현했다. 모의 서버 및 로컬 DB로 검증했으며 실계정 저장, Google 인증 및 네이티브 검증은 남아 있다. 후속 단계는 별도 요청 후 진행한다.

Phase 06은 [MY와 개인정보](MY_PRIVACY.md)를 구현했다. 실제 프로젝트의 [SQL 적용, 메일 설정과 함수 배포](MY_SETUP.md), 전용 계정과 네이티브 검증이 남아 있다. Phase 07 코드는 [배포 및 실제 테스트](GOOGLE_CALENDAR_SETUP.md)가 남아 있다. Google 로그인과 Calendar 권한은 분리한다. 공유 스냅샷과 업무별 위젯은 별도 요청에 따른다. 각 단계는 기존 탭·테마 회귀 검사를 포함한다.

## Phase 09 순서

09-01은 사용자 실기기 확인을 마쳤다. [09-02~07 통합 결과](WIDGET_INTEGRATION.md)에서 위젯별 제공 범위와 09-08 이후 항목을 확인한다.

- 09-01은 Android 날짜 위젯, Config Plugin과 빌드 검증이다. [기기 확인 절차](NATIVE_BUILD_GUIDE.md)와 [검증 결과](QA_CHECKLIST.md)를 확인한다.
- 09-02에서는 기기에서 기반 동작을 먼저 확인하고 Widget Data Service, Expo Native Module, 버전이 있는 스냅샷과 계정 전환 정리를 검증한다.
- 09-03~07은 D-Day → Today 일정 → To-Do → 월간 캘린더 → Overview 순서다.
- 09-08~11은 인스턴스별 설정 → 동기화와 백그라운드 갱신 → 보안과 예외 처리 → 빌드 및 실기기 QA 순서다. 앞 단계 검증 후 별도 요청으로 진행한다.
