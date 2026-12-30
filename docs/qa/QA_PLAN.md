# DAYS 전체 QA 계획

## 평가 기준

- 기준 버전 0.2.3, feature/days-calendar-plus, 3d32d047b238dc1807dcc528a55b679f5bc4a36c
- 안정화 버전 0.2.4, fix/days-full-qa, 코드 기준 dadb68ead28a748d1b58df7967fcb1df55cdcdf7
- GitHub 브랜치 21개를 상호 포함 관계로 확인했다. Calendar Plus는 main보다 11개, 푸시 진단보다 7개, 후속 검토보다 1개 앞서고 다른 20개 브랜치에만 있는 커밋은 없다. 열린 이슈 검색은 0건이었다. 이전 Calendar Plus 문서에서 번들·실기기·계정 및 동기화 검증 보류를 확인했다.
- 월·주·일·목록과 표시 설정, 푸시 진단, 계정별 저장소 구현을 확인했다. Android 위젯은 날짜, D-Day, Today, Task, 월간, Overview, Together, Routine 8종이다. DAY SPLIT의 평가 대상은 저장소의 앱·웹 브랜드 자산이다. 신규 기능과 보상 정책 변경은 제외한다.

## 우선순위와 진행 순서

P0는 계정 격리·인증·알림·데이터 손실·출시 차단, P1은 핵심 흐름과 경계, P2는 표시와 복구 가능 결함, P3는 후속 검토다. Severity는 사용자 영향으로 별도 결정한다.

1. Smoke에서 설치·로그인·일정 저장, Sanity에서 GNB별 상세·편집·팝업·취소와 복귀를 확인한다.
2. Functional, Negative, Boundary에서 동일 데이터로 정상 처리, 비정상 입력, 오프라인, 시간·개수 경계를 대조한다.
3. Integration에서 원본과 각 투영, Google, 커플, 알림을 비교한다. Exploratory와 Compatibility에서 빠른 전환과 기기별 레이아웃을 확인한다.
4. Security는 허가된 독립 시험 환경의 A·B와 비구성원 C, 합성 사진 및 데이터만 쓴다. Performance는 동일 기기의 두 빌드에서 시작·화면·메모리와 중복 요청을 비교한다. Regression은 결함 입력과 기존 테스트를 다시 수행한다.

## 실제 환경과 제한

Windows 셸과 Node 실행기가 프로세스 시작 전에 setup refresh had errors로 종료됐다. 로컬 Git 상태·ADB·SDK·빌드 도구·기존 Crash 로그를 확인하지 못했다. 로컬 변경은 건드리지 않았다. GitHub에서 SHA 기준으로 작업했다. QA 브랜치의 읽기 전용 Actions 워크플로는 Node 24, npm ci, typecheck, test, 세 플랫폼 Expo export를 요청하도록 구성했다. 확인 시 실행 기록이 없어 N/T다.

대체 실행은 V8 내장 Temporal·Intl, 메모리 저장소, 가상 타이머와 모의 SDK를 사용한다. 소스의 TS 타입과 모듈 경계를 제거하고 대상 함수 및 테스트 본문을 실행했다. 객체 키 순서를 무시하는 동등성 검사와 UTF-8 길이 검사를 적용했다. 원본 Node, polyfill, 렌더러, 실제 서버와의 차이는 남는다. 기기나 배포 권한이 필요한 단계는 미수행으로 유지한다. 운영 DB, 발송, 배포, main 병합, 사용자 앱 제거는 제외한다.

## 기록 및 종료

TEST_CASES.csv의 Result는 TC 단위 최신 판정이다. Baseline은 수정 전 대조 가능한 결과다. 함수 전용 TC는 플랫폼 칸이 N/A이며 기기 검증은 별도 TC다. 플랫폼 적용 범위가 다른 경우에만 해당 칸을 N/A로 둔다. N/T는 수행률 분모에 남긴다. 실행되지 않은 스크립트와 런타임 결함을 구별한다.

재현 시 익명화한 입력과 결과, TC ID, 반복 횟수를 기록한다. 같은 계층과 입력에서 개선 확인 시에만 Verified로 변경한다. 필수 기기, 계정 격리, 자동 검사, 푸시 및 업데이트 설치가 모두 확인되고 Critical·Major가 남지 않아야 GO를 검토한다.
