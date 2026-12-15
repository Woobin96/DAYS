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
