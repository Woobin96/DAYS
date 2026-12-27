# DAYS FRIENDS 출석 수집

| MY | 기본 친구 | 7일 보상 |
| --- | --- | --- |
| ![출석](card.png) | ![보유와 잠금](grid.png) | ![선물](award.png) |

Chrome에서 모의 계정과 임시 PostgreSQL 데이터를 사용한 화면이다. 실제 추첨 결과는 사용자마다 다르다.

## Supabase SQL Editor 적용 순서

1. 데이터 백업을 확인한다. [before.sql](before.sql)을 실행해 기존 함수, 컬럼, 트리거, 권한, 건수를 저장한다. 테이블 없음 오류나 함수 누락 시 진행을 멈춘다. CLI 이력만으로 재실행을 결정하지 않는다.
2. [기본 친구](../../supabase/migrations/202612230001_days_friends.sql)와 [히든 친구](../../supabase/migrations/202612240001_secret_friends.sql)가 순서대로 적용된 상태여야 한다. 수동 적용된 파일은 반복 실행하지 않는다. 히든 단계 누락은 [이전 검증 절차](../SECRET_FRIENDS.md)로 먼저 해결한다. days_friend_allowed, days_friend_updated, days_friend_single, days_friend_instance와 days_friend_collection(uuid), days_friend_seen(uuid,text), days_active_user()를 확인한다.
3. 신규 테이블이 이미 있으면 먼저 정의와 적용 여부를 대조한다. 미적용 시 이용자가 적을 때 [202612270001_friend_attendance.sql](../../supabase/migrations/202612270001_friend_attendance.sql) 전체를 새 쿼리 창에서 실행한다. 프로필 쓰기를 일시적으로 잠근다. 프로필의 현재 기본 친구만 LEGACY로 보존하며 이전 출석은 생성하지 않는다. 기존 히든 친구를 사용 중이면 장착을 유지하고 MY에서 첫 기본 친구를 선택할 수 있다.
4. [after.sql](after.sql)에서 누락 및 조기 지급 0, 기존 완료·히든 건수 보존, signed_in true, anonymous false, RLS true, writable false를 확인한다. 시험 계정으로 신규 앱을 열어 확인한다. 이전 앱은 기본 친구 전체를 선택할 수 있다고 표시해도 서버가 미보유 선택을 차단한다. 신규 앱으로 함께 전환한다.
5. 개발자 권한이 필요할 때만 Authentication → Users에서 본인의 UID를 확인한다. [부여](grant.sql) 또는 [해제](revoke.sql) 중 하나에서 YOUR_DEVELOPER_UID를 교체한다. 다시 앱을 열어 확인한다. 실제 획득 내역과 출석·할 일 횟수는 바뀌지 않는다. 해제 시 미보유 활성 친구는 첫 기본 친구 또는 보유 히든으로 대체하고 없으면 미선택으로 돌아간다. 미보유 친구의 전용 이름은 제거한다.

### Windows PowerShell

저장소 루트에서 아래 명령을 한 줄씩 실행한 뒤 매번 SQL Editor에 붙여넣는다. 복사 명령 자체는 서버를 바꾸지 않는다.

```powershell
Get-Content -Raw -Encoding UTF8 docs/attendance/before.sql | Set-Clipboard
Get-Content -Raw -Encoding UTF8 supabase/migrations/202612270001_friend_attendance.sql | Set-Clipboard
Get-Content -Raw -Encoding UTF8 docs/attendance/after.sql | Set-Clipboard
```

### 장애 및 복구

- 이전 RPC에 p_owner를 생략하면 조회할 수 없다. 기기에서 발생한 과거 오류의 실제 원인은 운영 응답 없이는 확정할 수 없다. 개발 로그에는 코드만 남긴다. PGRST202는 적용 대상 프로젝트와 함수 인자, 스키마 캐시를 확인한 뒤 필요 시 SQL Editor에서 `notify pgrst,'reload schema';`를 실행한다. 42501은 세션, 실행 권한, 소유권을 확인한다. 네트워크 복구 후 MY에서 다시 시도한다.
- 트랜잭션 실패 시 같은 세션에서 `rollback;` 후 사전 조회를 다시 한다. 커밋 후 문제라면 신규 앱 배포를 멈추고 먼저 출석 RPC의 authenticated 실행 권한을 일시 회수한다. 지급 기록과 소유권 트리거는 유지한다. 백업을 격리 환경에 복원해 차이를 대조하고 수정 마이그레이션으로 복구한 뒤 실행 권한을 복원한다. 구버전 트리거만 되돌리면 미보유 기본 선택이 허용되므로 피한다.

## 동작 및 경계

- 기존 days_friend_collection 응답을 재사용하는 days_friend_attend(p_owner,p_first,p_keep)는 활성 세션을 검사하고 profiles 한 행을 잠근다. p_first가 없으면 서울 시간 기준 서버 날짜로 한 번만 기록한다. 계정 표시용 시간대는 출석에 사용하지 않는다. 기기 시계, 해외 이동 및 DST에 관계없이 한국 자정에 갱신한다. 서버가 보내는 남은 시간은 재조회 예약에만 쓰인다. 위젯 작업은 이 RPC를 호출하지 않는다.
- p_first 지정 시 최초 지급과 활성화, 온보딩 완료를 원자적으로 처리한다. 7일 간격으로 56일까지 순서대로 미보유 기본 친구를 동일한 확률로 추첨한다. friend_basic_unlocks의 행이 소유권과 지급 영수증을 겸한다. 첫 지급은 부분 고유 인덱스, 날짜와 구간은 계정별 고유 키로 보호한다. days_friend_seen은 두 종류의 확인을 지원한다.
- days_friend_allowed가 프로필 직접 쓰기도 검사한다. 관리자 권한은 friend_admin_entitlements에서만 읽으며 앱 저장소에 저장하지 않는다. 신규 테이블은 RLS로 보호하고 출석과 기본 소유권만 본인 조회를 허용한다. 프로필 삭제 시 연쇄 정리된다. 기존 완료 기록·위젯·GNB는 그대로 사용한다.
- 온라인 확인 전에는 미확인 상태를 표시한다. 소유권은 계정별 세션 메모리 캐시다. 오프라인 재시작 시 소유권이 다시 확인될 때까지 장착 표시가 보류될 수 있다. 확인 전 앱 종료 시 다음 동기화에서 연출이 재개된다. 동시에 켜진 두 기기에서는 확인 전 같은 연출을 볼 수 있다. 승인된 앱 요청과 동일한 인증 요청이 실제 화면 실행에서 왔는지는 서버에서 증명하지 않는다.

## 검증 결과

- PASS · [320px 다크 모드 개발자 화면](admin.png)에서 12/12를 확인하고 할 일 조건 없이 고스티를 장착했다. 모의 계정에서만 권한을 부여했다.

- PASS · TypeScript, 변경 TS 및 테스트 파일 ESLint, npm test 84개, Expo Web/Android/iOS export, Android ARM64 assembleRelease, 전용 check.gradle로 실행한 위젯 Robolectric 11개. 앱과 같은 패키지·서명·버전 코드 7의 로컬 검증 빌드이며 공개 GNB APK는 변경하지 않았다.
- PASS · Chrome 모의 로그인, 첫 선택, 건너뛰기 후 MY 선택, Today에서 MY 열기, 잠금 안내, 출석 선물과 나중에 선택 후 재실행. 실제 계정에는 테스트 기록을 넣지 않았다.
- PASS · 임시 PostgreSQL 16에서 6개 동시 접속 중 최초 선택 하나만 성공했다. 다른 세션 시간대로 동시 출석해도 같은 보상 2개를 반환했다. 기존 할 일 51개까지 중복과 임계값도 검사했다.
- PASS · PGlite에서 이전 상태 이관과 재적용, 활성 히든과 누적 51회 보존, 최초 선택 지연, 1·6·7·8·13·14·15·21·28·35·42·49·55·56·57·100일, 다른 사용자·만료 세션·익명·직접 쓰기 차단, 권한 부여와 회수, 계정 삭제, 적용 전후 SQL을 검증했다. 모모를 선택한 800개 테스트 계정의 첫 보상은 나머지 8종만 85~110회씩 나왔다. 분포 관찰은 확률의 수학적 증명이 아니다.
- PASS · 테스트 DB의 시각을 대체해 미국 DST 전환일 한국 시각 23:59:59와 다음 날 00:00:00을 확인했다. 뉴욕에서 오클랜드로 세션 시간대를 바꾸어도 출석이 추가되지 않았다.
- NOT TESTED · 운영 Supabase, 실계정 이메일·Google 로그인, 기기 간 오프라인 복구와 앱 강제 종료·재설치, 실기기 폴드·스크린리더·위젯·알림, iOS 네이티브 빌드, Google Calendar 실제 동기화. 운영 적용 후 시험 계정으로 확인한다.

테스트 환경에 @electric-sql/pglite를 설치하고 `node tests/sql/attendance.mjs <테스트 환경 경로>`로 재현한다. Windows에서 pg와 @embedded-postgres/windows-x64를 설치한 영문 경로로 `node tests/sql/parallel-friends.mjs <테스트 환경 경로>`를 실행한다. 둘 다 운영 연결 정보가 필요 없다.
