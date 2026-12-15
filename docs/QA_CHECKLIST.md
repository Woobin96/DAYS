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
