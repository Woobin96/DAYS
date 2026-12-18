# Phase 07 배포 순서

대상은 Phase 06까지 적용한 DAYS 프로젝트다. 실제 운영 프로젝트와 분리된 테스트 환경에서 먼저 확인한다. 기존 DB 초기화, 이전 SQL 재실행, 로그인용 OAuth 설정 변경은 필요 없다.

## 1. Supabase SQL Editor

백업 상태와 프로젝트 ref를 확인한다. 아래 조회는 데이터를 변경하지 않는다. 전후에 같은 쿼리를 실행한다.

```sql
with expected(name,visible) as (values
 ('google_calendar_connections',true),('google_calendars',true),
 ('google_calendar_events',true),('google_calendar_event_links',true),
 ('google_calendar_vault',false),('google_calendar_sync_state',false),
 ('google_calendar_oauth',false),('google_calendar_locks',false)
), routines as (
 select to_regprocedure('public.days_gc_lock(uuid,uuid)') as l,
        to_regprocedure('public.days_gc_commit(uuid,uuid,text,jsonb)') as c
)
select e.name, e.visible as expected_read,
 not exists (select from unnest(array['profiles','calendars','events','dday_items','task_items','legal_documents','user_consents']) t
             where to_regclass('public.'||t) is null)
 and to_regprocedure('days_private.days_active_user()') is not null
 and to_regprocedure('public.days_removal_files(uuid)') is not null as base_ready,
 p.oid is not null as present,p.relrowsecurity as rls,
 has_table_privilege('anon',p.oid,'select,insert,update,delete') as anon_access,
 has_table_privilege('authenticated',p.oid,'select') as user_read,
 has_table_privilege('authenticated',p.oid,'insert,update,delete') as user_write,
 (select count(*) from pg_policy where polrelid=p.oid and polname='gc_owner') as owner_policies,
 (l is not null)::int+(c is not null)::int as rpc_count,
 has_function_privilege('service_role',l,'execute') and has_function_privilege('service_role',c,'execute')
 and not has_function_privilege('anon',l,'execute') and not has_function_privilege('anon',c,'execute')
 and not has_function_privilege('authenticated',l,'execute') and not has_function_privilege('authenticated',c,'execute') as rpc_restricted
from expected e cross join routines left join pg_class p on p.oid=to_regclass('public.'||e.name)
order by e.name;
```

1. 8행 모두 `base_ready=true`, `present=false`, `rpc_count=0`이면 [202612160004_google_calendar.sql](../supabase/migrations/202612160004_google_calendar.sql) **이 파일 하나만** 처음부터 끝까지 한 번 실행한다. 이전 단계 의존성이 누락되거나 일부만 적용돼 있으면 실행을 멈추고 적용 이력부터 확인한다.
2. 적용 후 8행 모두 present·rls·rpc_restricted는 true, anon_access·user_write는 false, rpc_count는 2여야 한다. user_read는 expected_read와 같아야 하며 true인 네 곳만 owner_policies가 1이다. 이미 이 상태라면 건너뛴다.
3. 아래 조회로 두 버전 행을 확인한다. 운영 약관 확정이나 동의 증빙을 의미하지 않는다.

```sql
select kind,version,purpose from public.legal_documents where version='draft-2026.12.16-gc';
```

## 2. Google Cloud와 Google Auth Platform

1. 기존 Google 로그인과 **다른 Google Cloud 프로젝트**를 만든다. [Google의 권한 철회 범위](https://developers.google.com/identity/protocols/oauth2/web-server#tokenrevoke)는 프로젝트 내 여러 클라이언트에 걸친다. 한 프로젝트에서 클라이언트 ID만 나누면 기존 로그인 권한에도 영향이 갈 수 있다.
2. APIs & Services의 Library에서 Google Calendar API를 사용 설정한다. Google Auth Platform의 Branding에 실제 앱 이름과 지원 연락처를 넣고 Audience에서 대상과 테스트 사용자를 지정한다. 외부 테스트 상태에서는 장기 갱신을 전제로 운영하지 않는다.
3. Data Access에 [Calendar 권한](https://developers.google.com/workspace/calendar/api/auth) 두 개를 추가한다. `https://www.googleapis.com/auth/calendar.calendarlist.readonly`는 목록과 역할 확인용이다. `https://www.googleapis.com/auth/calendar.events`는 선택한 캘린더 일정 조회·수정용이다. 읽기 전용 또는 소유 캘린더 전용 권한으로는 편집 권한이 있는 공유 캘린더에서 쓰기가 불가능하다.
4. Clients에서 **Web application** 유형을 생성한다. Authorized redirect URIs에 아래 한 줄을 등록한다. PROJECT_REF는 Supabase Dashboard에서 확인한 프로젝트 식별자로 바꾼다. 실제 값은 함수의 SUPABASE_URL 뒤에 해당 경로를 붙인 값과 정확히 일치해야 한다. 마지막 슬래시는 없다.

```text
https://PROJECT_REF.supabase.co/functions/v1/google-calendar-callback
```

5. 새 클라이언트의 ID와 Secret은 아래 서버 설정에서만 사용한다. Supabase Auth의 Google Provider와 기존 로그인 콜백은 그대로 둔다. Calendar 연결에는 앱의 Android 클라이언트 ID나 localhost를 Google 콜백으로 등록하지 않는다.
6. 공개 출시 전 실제 운영자와 보존·삭제 정책을 확정하고 도메인 확인, 공개 HTTPS 홈페이지·개인정보 처리방침·약관, 권한별 용도와 시연 자료를 준비한다. [Google 사용자 데이터 정책 및 Limited Use](https://developers.google.com/terms/api-services-user-data-policy)를 검토하고 필요한 OAuth 앱 검증을 마친다. 앱 내부의 초안만으로 검증 완료를 주장하지 않는다.

## 3. Supabase Dashboard → Edge Functions → Secrets

| 이름 | 값 |
|---|---|
| GC_CLIENT_ID | Calendar 전용 웹 OAuth 클라이언트 ID |
| GC_CLIENT_SECRET | 같은 클라이언트의 비밀 값 |
| GC_TOKEN_KEY | 안전한 난수 32바이트의 표준 Base64. 환경별로 따로 관리하고 암호화된 별도 백업을 둔다. 임의로 교체하면 기존 토큰 복호화와 철회가 실패한다. |
| GC_WEB_ORIGINS | 허용할 웹 origin을 쉼표로 구분한다. 로컬은 `http://localhost:8096`이며 배포 시 실제 HTTPS origin을 추가한다. 경로·끝 슬래시·와일드카드는 제외한다. |

키를 준비할 때 PowerShell에서 아래 명령으로 화면에 출력하지 않고 클립보드에 복사할 수 있다. 클립보드 동기화·기록을 끈 신뢰할 수 있는 PC에서만 사용하고 등록과 백업 직후 클립보드를 비운다. 기존 키가 있으면 새로 생성하지 않는다.

```powershell
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$rng.Dispose()
Set-Clipboard -Value ([Convert]::ToBase64String($bytes))
```

[함수 런타임 기본 환경변수](https://supabase.com/docs/guides/functions/secrets) SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY 제공 여부를 확인한다. 이 구현은 서버에서 기존 키 형식을 사용한다. 앱에는 기존 EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY만 필요하다. 관리자 키·Google 비밀·토큰·콜백 URL 쿼리를 앱 환경변수, Git, 채팅 또는 로그에 남기지 않는다.

## 4. 함수와 앱 배포

DAYS 저장소 루트에서 PROJECT_REF를 바꾼다. SQL 적용 후 탈퇴 함수까지 함께 갱신하고 그 다음 앱을 공개한다.

```powershell
npx.cmd supabase login
npx.cmd supabase functions deploy google-calendar --project-ref PROJECT_REF
npx.cmd supabase functions deploy google-calendar-callback --no-verify-jwt --project-ref PROJECT_REF
npx.cmd supabase functions deploy delete-account --project-ref PROJECT_REF
npm.cmd ci
npm.cmd run web -- --localhost --port 8096
```

[함수 인증 설정](https://supabase.com/docs/guides/functions/auth)에서 외부 브라우저가 GET으로 접근하는 callback에만 JWT 검사를 끈다. 나머지 두 함수에는 인증과 활성 세션 검사가 필요하다. Web 배포 시 /my 직접 요청도 앱으로 보내고 같은 탭에서 복귀할 수 있도록 구성한다. Web의 최종 복귀 주소는 허용 origin + /my이다.

Android는 `com.woobin96.days`, scheme `days`를 Expo 설정에서 확인한 뒤 [네이티브 빌드 안내](NATIVE_BUILD_GUIDE.md)를 따른다. expo-network 추가로 기존 설치본을 다시 빌드한다. 시스템 브라우저에서 Google → HTTPS 함수 → `days://my`로 돌아온다. Expo Go로 APK 동작을 판정하지 않는다. 실제 서명된 설치본에서 취소·콜드 스타트·복귀·세션 복원을 확인한다.

## 5. 격리된 실환경 확인

- 테스트 사용자와 별도의 빈 Google 테스트 캘린더를 준비한다. 일반 로그인 후 MY → Google Calendar에서 거부·재시도·연결을 확인한다. 업무·개인 캘린더는 선택하지 않는다.
- 시험 캘린더 하나만 켜고 첫 동기화 시각을 확인한다. DAYS와 Google 양쪽에서 시험 일정만 추가·변경·삭제하고 지금 동기화, Today, 필터, 새로고침, 반복 예외, 시간대와 읽기 전용 권한을 확인한다.
- 두 기기 동시 수정, 네트워크 중단·복귀, Google 계정에서 권한 철회 후 재연결, 다른 DAYS 사용자 데이터 차단을 확인한다. 연결 해제 뒤 Google 원본과 DAYS 자체 일정이 각각 남는지 확인한다. 탈퇴 시험은 폐기할 전용 계정에서만 한다.
- redirect_uri_mismatch는 HTTPS 주소, 401은 로그인 세션·함수 인증, 설정 오류는 SQL 적용 여부·배포 ref·Secrets·웹 포트부터 점검한다. 철회 실패 시 키와 네트워크를 복구한 뒤 다시 시도한다. [설계와 제한](GOOGLE_CALENDAR.md) 및 [QA 기록](QA_CHECKLIST.md)을 함께 참고한다.

<a id="dday-sync"></a>
## 2026-12-18 · D-Day 추가 적용

1. 기존 Phase 04와 07 적용 여부를 확인한다. SQL Editor에서 [202612180001_dday_google.sql](../supabase/migrations/202612180001_dday_google.sql)만 한 번 실행한다. 기존 일정이나 디데이를 삭제하지 않는다.
2. 저장소 루트에서 아래 명령으로 기존 함수를 갱신한다. PROJECT_REF에 실제 프로젝트 식별자를 넣는다. 기존 JWT 검사를 유지한다. 추가 함수, OAuth 범위, 비밀값 또는 Cron은 없다.

```powershell
npx.cmd supabase functions deploy google-calendar --project-ref PROJECT_REF
```

3. 갱신한 앱을 실행한다. 설치본은 다시 빌드한다. MY → Google Calendar에서 전용 테스트 캘린더 동기화를 켜고 **기본 저장 캘린더**로 선택한다. 기존 권한 calendar.calendarlist.readonly, calendar.events와 Google의 writer 또는 owner 역할이 필요하다. 권한이 만료되면 같은 계정으로 재연결한다.
4. 새 디데이의 저장 화면에 표시된 대상 이름을 확인한다. 기존 디데이는 자동 일괄 전송하지 않는다. 원하는 항목을 열어 수정 → 저장한다. 제목과 기준일, 반복 설정만 전송하며 공유 캘린더에서는 다른 참여자에게 보일 수 있다. 기본 저장 대상이 DAYS라면 동기화를 켠 쓰기 가능한 Google 기본 캘린더를 사용한다. 대상이 없으면 대기하며 설정 후 재시도한다.
5. 별도 테스트 캘린더에서 과거·미래 날짜, 연례 반복, 날짜 이동과 반복 해제, 삭제를 확인한다. 네트워크를 차단하고 복구한 뒤 D-Day 탭의 **Google 동기화 다시 시도**로 중복 없이 반영되는지 확인한다. 연결 해제 시 Google 원본을 보존하므로 대기 중인 삭제는 해제 전에 처리한다. [동작과 제한](GOOGLE_CALENDAR.md#dday-sync)
