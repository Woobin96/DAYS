# 인증 구조

## 초기화와 접근 제어

ThemeProvider가 저장된 설정과 폰트를 복원하고 SessionProvider가 인증 상태를 결정한다. 첫 로고와 브랜드명, 슬로건, 세션 확인 단계를 지연 없이 표시한다. 테마와 폰트는 8초 후 기본값으로 진행하고, 세션 검사는 25초가 지나면 재시도 화면으로 이동한다. 일반 HTTP 요청은 12초, 계정 삭제 함수 요청은 60초 제한을 적용한다.

|상태|화면과 조건|
|---|---|
|INITIALIZING|저장 세션 확인 중, 로그인과 탭은 아직 렌더링하지 않음|
|UNAUTHENTICATED|로그인, 가입, 인증 안내, 비밀번호 찾기|
|REFRESHING|포그라운드 복귀 또는 사용자 변경 시 재검증|
|AUTHENTICATED|getSession, 서버 getUser, 이메일 확인 및 현재 프로필 조회 성공 후 탭 허용|
|ERROR|보호 화면을 닫고 재시도와 로그아웃 제공|

앱은 Stack.Protected로 인증 전후 경로를 교체한다. 개발 빌드에서 연결 설정이 없을 때만 Preview를 명시적으로 선택할 수 있다. 배너가 유지되며 사용자 객체와 서버 클라이언트를 생성하지 않는다. 추후 데이터 접근은 인증된 account.id와 RLS 양쪽을 요구한다. 계정별 리소스 링크는 인증 완료 후 기존 LinkHandler 계약으로 권한을 검증한다.

## PKCE와 이메일

- src/services/auth/client.ts가 SDK 인스턴스를 관리한다. Web은 같은 창으로 이동하고 네이티브는 expo-web-browser를 사용한다. Hermes에서 필요한 난수와 SHA-256을 expo-crypto로 제공한다. SDK URL 자동 처리를 끄고 /auth/callback에서 Google과 가입 확인 코드를 교환한다. 쿼리의 오류와 코드 형식을 검사하고 진행 중인 동일 코드 요청은 같은 Promise를 공유한다. Web 주소에서 처리 중인 인자를 지운다.
- 가입 요청 성공과 세션 생성을 구분한다. 세션이 없으면 이메일 안내와 재전송 대기 시간을 표시한다. 이메일은 인증 안내 동안 메모리로 전달한다. 계정 존재 여부와 원본 서버 오류는 화면에 노출하지 않는다.
- /auth/recovery는 재설정 전용 SDK와 별도 키를 쓴다. PKCE verifier만 영속화하고 복구 세션은 메모리에 둔다. SDK가 복구 요청으로 분류한 코드와 서버 사용자를 검증한 후에만 새 비밀번호를 받는다. 변경 직전 ID를 재확인하고 변경 후 global 로그아웃을 요청한다. 복구 화면 이탈 또는 완료 시 메모리를 비운다. 실패한 전역 종료는 화면에 안내한다. SDK 버전 변경 시 복구 결과의 redirectType과 verifier 저장 규칙을 재검증한다.

## 세션과 저장

Supabase의 persistSession 및 autoRefreshToken을 사용한다. 네이티브는 AppState에 맞춰 자동 갱신을 중단·재개한다. SDK 이벤트에서 후속 조회를 예약해 콜백 내부 재진입을 피한다. 검사 세대 번호가 일치하는 결과만 화면에 반영한다. 일시적 네트워크 실패에서는 저장값을 유지하고 재검증한다. 로그인 사용자나 유효한 프로필이 확인되지 않으면 접근을 차단한다.

- 네이티브는 SecureStore의 기기 전용 키에 유니코드 450자 단위로 나눠 기록한다. 새 조각을 모두 기록한 후에 활성 슬롯과 개수를 교체하고 이전 조각을 삭제한다. 강제 종료로 남은 비활성 조각은 참조하지 않는다. 실제 기기 용량과 키체인 동작은 별도 확인 대상이다. [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/)
- Web은 프로젝트별 localStorage를 사용한다. 같은 origin의 스크립트가 접근할 수 있어 XSS 방어가 필요하다. 임의 HTML과 외부 스크립트 삽입을 금지하고 배포 환경의 CSP에서 스크립트와 연결 대상을 제한한다. 비밀번호를 별도 저장하지 않는다. 인증 응답, 토큰 및 콜백 원문은 로그에 남기지 않는다.
- MY에서 확인 후 local 로그아웃으로 해당 기기의 세션을 종료한다. 서버 종료 여부가 불확실하면 안내한다. 이전 사용자 메모리와 보호된 화면은 해제하고 로컬 테마는 유지한다. 추후 계정 변경 및 로그아웃 시 clear 경계에 NotificationService.cancelAll, NotificationDevice.revokeToken, WidgetService.clearAll 정리를 연결한다. 현재 알림과 위젯 정리는 설계 단계다.

## 프로필과 RLS

auth.users 생성 트리거와 기존 계정 보강 SQL로 ID별 한 행을 만들며 충돌 시 기존 값을 유지한다. 닉네임과 Google 이름, 아바타는 초기값이며 이메일은 인증 사용자에서 읽는다. MY와 Today는 DAYS 프로필 사진 또는 이니셜을 표시한다. 사용자 메타데이터를 권한 판정에 쓰지 않는다.

profiles 정책은 auth.uid()와 JWT의 session_id가 auth.sessions의 유효한 본인 행에 해당할 때만 조회와 수정을 허용한다. authenticated 역할의 수정 범위는 nickname과 avatar_url이다. 익명 접근, 사용자 직접 추가·삭제 및 ID 변경 권한을 부여하지 않는다. JWT 만료 전이라도 제거된 세션은 해당 정책에서 차단된다. 후속 테이블에도 별도 RLS가 필요하다. [Supabase 세션](https://supabase.com/docs/guides/auth/sessions) · [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)

Phase 06에서 이메일 변경은 확인 메일 절차, 회원 탈퇴는 이메일 번호 검증과 서버 전용 관리자 삭제를 사용한다. [상세 정책](MY_PRIVACY.md) · [배포 순서](MY_SETUP.md)
