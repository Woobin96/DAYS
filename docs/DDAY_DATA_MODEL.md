# Phase 04 · Supabase 적용 가이드

기존 DAYS 프로젝트에서 profiles, calendars, events, event_categories와 days_private.days_active_user()가 이미 있는지 확인한다. 기존 SQL을 재실행하지 않는다. 같은 이름의 테이블·버킷이나 다른 접근 정책이 이미 있으면 적용을 멈추고 내용을 비교한다.

1. [Supabase Dashboard](https://supabase.com/dashboard)에서 앱이 사용하는 프로젝트와 연결 주소를 대조한다. SQL Editor → New query를 연다.
2. 아래 조회로 기존 스키마와 정책을 확인한다. 기존 Storage의 모든 버킷을 허용하는 정책이 있으면 먼저 범위를 점검한다. PostgreSQL의 허용 정책은 합쳐질 수 있다.
3. 신규 [202612160001_dday.sql](../supabase/migrations/202612160001_dday.sql) 전체만 새 쿼리에 붙여넣고 한 번 Run한다. 기존 데이터 삭제나 초기화가 필요 없다. 버킷도 SQL이 생성한다.
4. 같은 조회를 다시 실행한다. 두 테이블의 RLS가 true, 버킷의 public이 false이고 함수와 정책이 존재해야 한다. Storage 화면에서도 private 상태를 확인한다. 앱의 기존 공개 환경 변수만 사용한다.

```sql
select to_regclass('public.profiles'), to_regclass('public.calendars'),
       to_regclass('public.events'), to_regclass('public.event_categories'),
       to_regprocedure('days_private.days_active_user()'),
       to_regprocedure('days_private.dday_change()'),
       to_regprocedure('public.days_order_ddays(uuid[])');
select tablename, rowsecurity from pg_tables
 where schemaname='public' and tablename in ('dday_items','dday_image_jobs');
select schemaname, tablename, policyname, roles, cmd, qual, with_check
 from pg_policies where
 (schemaname='public' and tablename in ('dday_items','dday_image_jobs'))
 or (schemaname='storage' and tablename='objects');
select id, public, file_size_limit, allowed_mime_types
 from storage.buckets where id='dday-images';
select indexname from pg_indexes where schemaname='public' and tablename='dday_items';
```

## 저장 방식

- dday_items는 원본과 규칙을 저장한다. target_date와 start_date는 DATE, calculation_type은 down·elapsed·inclusive다. annual과 auto_days는 독립적이다. milestones는 원본 행에 포함된 제한된 정수 배열이라 다른 사용자의 ID를 연결할 수 없다. 실제 일수·다음 발생일·진행률은 저장하지 않는다.
- dday_read, dday_insert, dday_update, dday_delete가 활성 세션 소유자만 허용한다. UPDATE는 기존 및 새 행을 모두 검증한다. ID, 소유자, revision과 서버 시각은 일반 수정 대상에서 제외한다. 수정·삭제 요청은 원래 revision을 조건으로 사용한다.
- days_private.dday_change() 트리거는 동일 트랜잭션에서 기존 대표를 해제하고 버전을 갱신한다. dday_one_feature 부분 고유 인덱스가 사용자별 최대 한 개를 보장한다. 고정은 별도다. public.days_order_ddays(ids uuid[])는 호출자 권한으로 전체 본인 ID 순서를 일괄 변경하며 누락·중복 시 롤백한다. 보기 방식은 로컬 사용자별 설정이다.
- dday_image_jobs는 업로드 직전과 사진 교체·삭제 시 정리할 경로를 기록한다. job_read, job_insert, job_delete만 허용하고 UPDATE는 부여하지 않는다. 정상 저장 시 트리거가 새 경로의 작업을 제거한다.
- dday-images는 5 MiB 이하 JPEG만 허용한다. 사용자 UUID/디데이 UUID/사진 UUID.jpg 경로를 매번 새로 만든다. dday_image_read, dday_image_add, dday_image_remove 정책이 사용자 경로와 세션을 검증한다. 덮어쓰기는 허용하지 않으며 참조 중인 사진은 삭제할 수 없다. 15분 서명 URL은 메모리에서만 이용한다. URL을 외부로 공유하면 만료 전까지 접근이 가능하므로 로그에 기록하지 않는다.
- 새 업로드 실패 및 DB 거부 시 Storage API로 정리한다. DB 응답이 유실되면 성공 여부가 불명확하므로 즉시 지우지 않는다. 다음 세션에서 1시간 이상 지난 작업을 최대 20개씩 재시도한다. 사용자에게 앱 재접속이 없으면 자동 정리가 보장되지 않는다. Storage 메타데이터를 SQL로 직접 삭제하지 않는다.

[Storage 접근 제어](https://supabase.com/docs/guides/storage/security/access-control) · [파일 업로드](https://supabase.com/docs/reference/javascript/storage-from-upload)

관리자 SQL 조회만으로 실제 RLS 통과를 판단하지 않는다. 별도 테스트 계정 A/B에서 다른 ID와 이미지 경로에 대한 읽기·수정·삭제 거부를 확인한다. 실서버 적용과 메일·OAuth·기기 검증은 [QA 기록](QA_CHECKLIST.md)을 참고한다.
