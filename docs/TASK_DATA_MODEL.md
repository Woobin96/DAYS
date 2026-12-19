# Phase 05 할 일 저장과 SQL 적용

## 기존 DAYS 프로젝트에서 적용하기

Supabase Dashboard에서 앱과 같은 프로젝트인지 확인하고 SQL Editor의 새 쿼리에서 아래 **조회문**을 먼저 실행한다. 개인 데이터는 조회하지 않는다. 적용 후에도 같은 쿼리를 사용한다.

```sql
with expected(name) as (
  values ('task_lists'), ('task_items'), ('task_occurrences')
)
select e.name,
       to_regprocedure('days_private.days_active_user()') is not null
       and to_regclass('public.profiles') is not null
       and to_regclass('public.events') is not null
       and to_regclass('public.dday_items') is not null as base_ready,
       c.oid is not null as present, c.relrowsecurity as rls,
       (select count(*) from pg_policies p
         where p.schemaname='public' and p.tablename=e.name
         and p.policyname in ('task_read','task_add','task_edit','task_remove')) as policies,
       has_table_privilege('anon', c.oid,'SELECT, INSERT, UPDATE, DELETE') as anon_access,
       (select count(*) from pg_proc p join pg_namespace n on p.pronamespace=n.oid
         where (n.nspname='public' and p.proname in
            ('days_task_page','days_task_write','days_task_move_list'))
            or (n.nspname='days_private' and p.proname in
            ('seed_task_lists','task_signup','valid_checklist'))) as functions_found,
       exists (select 1 from pg_trigger
          where tgrelid='auth.users'::regclass and tgname='days_signup_tasks'
            and tgenabled <> 'D') as signup_trigger
from expected e left join pg_class c on c.oid=to_regclass('public.'||e.name)
order by e.name;
```

1. Phase 01 프로필, 03 일정, 04 디데이까지 반영한 DB가 전제다. 세 행 모두 `base_ready=true`, `present=false`, `functions_found=0`, `signup_trigger=false`일 때만 진행한다. 기존 Migration은 재실행하지 않는다.
2. 새 쿼리에 [202612160002_tasks.sql](../supabase/migrations/202612160002_tasks.sql) **한 파일 전체**를 복사해 한 번 실행한다. BEGIN부터 COMMIT까지 한 트랜잭션이다. 기존 사용자에게 기본 목록 8개를 넣고 가입 트리거로 새 사용자에게도 준비한다. 예시 할 일은 생성하지 않는다. 기존 테이블·이미지 버킷·OAuth·환경변수 변경은 없다.
3. 위 조회문에서 세 행 모두 `present=true`, `rls=true`, `policies=4`, `anon_access=false`, `functions_found=6`, `signup_trigger=true`인지 확인한다. 처음부터 이 결과라면 SQL 적용을 건너뛴다. 이 검사는 구조 확인용이다. 사용자 권한과 저장은 아래 절차로 별도 검증한다.
4. 사전 조건 불충족, 부분 존재, 실행 오류나 결과 불일치 시 중단한다. 같은 세션에서 실패한 트랜잭션이 열린 경우에만 롤백한다. 첫 오류, 실제 객체 정의와 적용 이력을 대조한 뒤 필요한 변경만 별도 교정 SQL로 검토한다. 초기화, 테이블 삭제, 무조건 재실행은 피한다.

## 데이터 모델

|테이블|식별자와 용도|
|---|---|
|task_lists|사용자와 목록 ID 조합. 사용자별 이름 유일, 색상·아이콘·순번 저장. personal은 삭제 제한.|
|task_items|사용자와 UUID 조합. 단건 또는 시리즈 원본. 제목·메모·목록·시작일·마감일·시각·시간대·우선순위·반복·종료 경계·표시 여부·정렬 순서·알림 분·완료 일시·수정 버전과 생성/수정 시각.|
|task_occurrences|사용자·원본 ID·최초 발생일 조합. 변경한 회차의 값과 완료 일시, 취소 여부. 원본 전체 삭제 시 함께 삭제.|

완료 상태는 `completed_at` 값의 존재로 판별한다. 한 단계의 하위 항목은 순서가 있는 JSONB 배열로 함께 저장한다. 원본과 회차에서 항목별 고유 ID, 제목, 완료 여부를 검증하며 최대 100개다. 정렬과 완료 표시 옵션은 기기별로 유지한다. 마감일과 목록에 사용자별 인덱스를 둔다.

## 권한 및 쓰기 경계

- 세 테이블에 RLS를 적용한다. authenticated의 SELECT·INSERT·UPDATE·DELETE는 활성 세션의 `days_private.days_active_user()`와 행 소유자가 일치해야 한다. UPDATE는 변경 전후 모두 확인하고 수정 가능 열을 한정한다. 사용자 ID를 포함한 외래 키가 다른 사용자의 목록과 원본 참조를 막는다.
- public 및 anon의 테이블 접근과 업무 RPC 실행을 차단한다. 기본 목록 초기화는 검색 경로를 고정한 비공개 함수에만 부여한다. 앱은 기존 Supabase 공개 키와 로그인 세션을 사용한다.
- `days_task_page`는 원본 50건과 조회 기간 관련 예외를 묶어 UUID 커서로 반환한다. `days_task_write`는 원본 잠금과 revision 확인으로 오래된 저장을 거부한다. `days_task_move_list`는 원본 및 회차를 선택한 목록으로 옮긴 뒤 빈 목록을 삭제한다. 세 RPC 모두 호출자 권한으로 실행한다.

## 실제 계정 검증 절차

개발용 별도 계정 A에서 새 목록·일반 할 일·반복 할 일과 체크리스트를 만든다. 한 회차만 완료하고 Today와 Calendar에서 대조한다. 앱 재시작과 재로그인 후 확인한다. 계정 B로 전환해 A의 목록·할 일이 보이지 않고 B의 세션으로 A의 식별자에 대한 읽기·수정·삭제·목록 참조가 차단되는지 확인한다. A로 돌아와 목록 이동, 개별 회차 수정과 삭제를 점검한다. 테스트로 만든 자료만 정리한다. SQL Editor의 관리자 조회와 Preview만으로 RLS 및 실제 동기화 성공을 판단하지 않는다.
