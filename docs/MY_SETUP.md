# MY · 배포 및 확인 순서

> Phase 07 코드에서 delete-account를 배포하기 전 [Google Calendar 추가 SQL과 함수 변경](GOOGLE_CALENDAR_SETUP.md)을 확인한다. 이미 Phase 06이 적용된 DB에 예전 SQL을 다시 실행하지 않는다.

Phase 05까지 적용한 DAYS 프로젝트에서 진행한다. 서버 배포 전에 테스트 프로젝트와 삭제 전용 테스트 계정을 준비한다. 로그인 중인 개인 계정이나 운영 데이터로 탈퇴를 시험하지 않는다.

## 1. SQL Editor에서 사전 확인

[Supabase Dashboard](https://supabase.com/dashboard)에서 앱의 대상 프로젝트를 확인한 뒤 SQL Editor의 새 쿼리에서 아래 읽기 전용 SQL을 실행한다. 사용자 데이터는 반환하지 않는다.

```sql
with expected(name) as (
  values ('legal_documents'),('user_consents')
), files as (
  select to_regprocedure('public.days_removal_files(uuid)') as rpc
)
select e.name,
  to_regprocedure('days_private.days_active_user()') is not null
    and to_regclass('public.profiles') is not null
    and to_regclass('public.events') is not null
    and to_regclass('public.dday_items') is not null
    and to_regclass('public.dday_image_jobs') is not null
    and to_regclass('public.task_occurrences') is not null
    and exists(select 1 from storage.buckets where id='dday-images' and not public)
    as base_ready,
  c.oid is not null as present, c.relrowsecurity as rls,
  (select count(*) from pg_policies where schemaname='public' and tablename=e.name) as policies,
  has_table_privilege('anon',c.oid,'SELECT') as anon_read,
  has_table_privilege('authenticated',c.oid,'UPDATE,DELETE') as client_rewrite,
  f.rpc is not null as files_rpc,
  has_function_privilege('authenticated',f.rpc,'EXECUTE') as client_files,
  has_function_privilege('service_role',f.rpc,'EXECUTE') as server_files,
  to_regprocedure('days_private.before_account_removal()') is not null as cleanup_function,
  exists(select 1 from pg_trigger where tgrelid='auth.users'::regclass
    and tgname='days_before_account_removal' and tgenabled<>'D') as cleanup_trigger
from expected e cross join files f
left join pg_class c on c.oid=to_regclass('public.'||e.name)
order by e.name;
```

- 두 행 모두 base_ready가 true이고 present, files_rpc, cleanup_function, cleanup_trigger가 모두 false인 경우에만 다음 단계로 이동한다.
- 이미 아래 적용 후 결과와 일치하면 SQL 실행을 생략한다. 일부만 존재하거나 이전 단계가 누락된 경우 중단하고 적용 이력과 실제 객체 정의를 비교한다. 실패하면 첫 오류를 확인하고 열린 실패 트랜잭션만 롤백한다. 기존 Migration 재실행, 데이터 초기화, 테이블 삭제를 하지 않는다.

## 2. Phase 06 신규 파일 적용

[202612160003_my_privacy.sql](../supabase/migrations/202612160003_my_privacy.sql) 한 파일의 BEGIN부터 COMMIT까지 한 번 실행한다. 이때 기존 회원의 데이터는 삭제되지 않는다. 계정 삭제 전 정리 트리거가 **향후 Auth 계정 삭제 전체**에 적용된다.

같은 조회문을 다시 실행한다. 두 행 모두 base_ready, present, rls, files_rpc, server_files, cleanup_function, cleanup_trigger가 true이고 client_rewrite와 client_files는 false여야 한다.

|테이블|policies|anon_read|
|---|---|---|
|legal_documents|1|true|
|user_consents|2|false|

문서 버전도 확인할 수 있다.

```sql
select kind, version, purpose, draft, published_at
from public.legal_documents order by kind,version;
```

초기 두 행은 draft-2026.12.16, draft=true, published_at=null이다. 실제 동의를 받기 전에 정식 문서를 별도로 승인해야 한다.

## 3. 인증 메일과 서버 함수

1. Authentication의 Email 제공자와 SMTP 발송 환경을 확인한다. [Supabase 이메일 OTP 안내](https://supabase.com/docs/guides/auth/passwordless-login/auth-email-otp)에 따라 Magic Link 또는 OTP 메일 템플릿에 `{{ .Token }}`을 포함한다. 가입 확인 템플릿도 코드 제공이 필요한 경우 기존 확인 링크를 보존한다. 코드 만료와 재전송 제한을 검토한다. 앱은 6~10자리 숫자를 받는다. Google로 로그인한 경우에도 같은 인증 이메일을 확인할 수 있어야 한다.
2. 이메일 변경은 [Secure email change](https://supabase.com/docs/reference/javascript/auth-updateuser)를 유지하고 기존 [리디렉션 설정](AUTH_SETUP.md)을 확인한다. 현재 주소와 새 주소의 확인 절차를 테스트한다.
3. DAYS 루트에서 [Supabase CLI 배포 안내](https://supabase.com/docs/guides/functions/deploy)에 따라 실행한다. PROJECT_REF는 실제 대상 프로젝트의 참조값으로 교체한다. 대시보드에 단일 index.ts만 복사하면 함께 사용하는 flow.ts가 누락된다.

```powershell
npx.cmd supabase login
npx.cmd supabase functions deploy delete-account --project-ref PROJECT_REF
```

4. 서버 런타임의 SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY가 설정되어 있는지 확인한다. 기존 키가 비활성화된 프로젝트는 배포 전 서버 쪽 키 구성을 검토한다. 앱의 환경변수는 기존 공개 URL과 Publishable Key만 사용한다. 관리자 키를 EXPO_PUBLIC 변수, 앱, 저장소에 넣지 않는다. 함수는 Authorization의 사용자 토큰을 Auth에서 검증하고 세션 RLS로 현재 프로필을 재확인한다. [함수 인증 설정](https://supabase.com/docs/guides/functions/auth)을 프로젝트의 서명 방식과 함께 확인한다.
5. 의존성이 바뀌었다. `npm.cmd ci` 후 Web은 `npm.cmd run web -- --localhost --port 8096`으로 실행한다. 기존 개발 빌드와 설치 APK는 네이티브 모듈 반영을 위해 재빌드한다. 웹/Expo Go는 별도 DAYS 빌드 번호를 표시하지 않는다.

## 4. 별도 계정에서만 검증

- 테스트 A와 B에 서로 다른 일정과 반복 기록, 디데이 사진, 할 일, 하위 항목을 준비한다. A에서 MY의 닉네임·사진·기기 설정을 변경하고 재시작한다. 두 형식의 파일에 B의 데이터, 서명 URL, 세션 키가 없는지 검사한 뒤 안전하게 정리한다.
- A의 탈퇴 화면 취소, 잘못된 번호, 만료 번호 및 새 번호 재시도를 점검한다. 테스트를 위해서도 토큰이나 인증번호를 기록하지 않는다.
- 삭제할 전용 계정 A인지 다시 확인한다. 본인 인증 및 최종 확인 후 로그인 화면과 서버에서 Auth 사용자·연결 데이터·사진 정리, 이전 세션 접근 거절을 확인한다. B의 데이터는 유지되어야 한다. 실제 서버 검증 전에는 성공을 단정하지 않는다.
- 사진 정리나 Auth 요청 중 오류가 나면 결과가 불명확할 수 있다. 먼저 계정 존재 여부와 남은 객체를 확인한다. 계정이 남아 있으면 새 인증번호로 다시 시도한다. 이미 제거된 사진은 복구되지 않는다. 계정이 사라졌다면 재가입으로 복구를 시도하지 않는다.

[설계와 정책](MY_PRIVACY.md) · [검증 기록](QA_CHECKLIST.md)
