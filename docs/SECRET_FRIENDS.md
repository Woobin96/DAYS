# Secret Friends 배포와 검증

## 운영 적용 순서

운영 DB에는 아직 적용하지 않았다. 기존 202612230001_days_friends.sql의 컬럼을 수동 적용한 프로젝트를 기준으로 한다. CLI 이력과 실제 스키마가 다를 수 있으므로 전체 마이그레이션 푸시나 과거 파일 재실행을 피한다. Edge Function, 신규 환경변수, Firebase 변경은 없다.

1. Supabase Dashboard에서 앱과 동일한 프로젝트에 들어가 SQL Editor의 새 쿼리에서 아래 사전 조회만 실행한다. 운영 변경 전 백업과 복구 가능 여부를 확인한다.
2. profiles의 캐릭터 컬럼 7개, character_revision 증가 트리거와 세션 함수, Task 두 테이블 및 쓰기 함수가 있어야 한다. 기존 허용 목록 제약은 profiles_character_id_check, 이름 검증은 character_name_valid이다. 별도 이름의 제약, 비활성 트리거, 불완전한 권한 또는 출처가 다른 동명 테이블이 있다면 정의를 먼저 대조한다. 신규 테이블이 이미 있다면 사후 검증으로 기존 적용 여부를 먼저 확인한다.
3. 준비가 끝나면 [202612240001_secret_friends.sql](../supabase/migrations/202612240001_secret_friends.sql) **한 파일 전체**를 새 쿼리에 복사해 한 번 실행한다. 처음부터 commit까지 함께 실행한다. 기존 사용자 정보를 바꾸지 않고 task_items와 task_occurrences의 쓰기를 잠시 잠근다. 이용량이 적을 때 적용한다. 잠금 대기 한도는 5초다.
4. 아래 사후 조회를 실행한다. 신규 앱에서 시험 계정으로 로그인하고 MY의 수집 기록과 Task 진행률을 대조한다. 사용자 소유의 실제 할 일을 테스트 목적으로 변경하지 않는다.
5. SQL 오류가 발생하면 커밋 전 변경은 트랜잭션 단위로 취소된다. 편집기에 실패한 트랜잭션이 남아 있으면 같은 연결에서 `rollback;` 한 뒤 사전 조회로 원인을 재확인한다. 응답만 끊겼다면 사후 조회로 커밋 여부부터 확인한다. 이미 커밋됐다면 신규 테이블을 삭제하거나 9종 제약으로 되돌리지 않는다. 획득·선택 데이터를 보존하는 후속 수정 SQL을 먼저 검증한다.

### 사전 조회

```sql
select column_name, data_type, is_nullable, column_default,
       has_column_privilege('authenticated','public.profiles',column_name,'UPDATE') as editable
from information_schema.columns
where table_schema='public' and table_name='profiles' and column_name like 'character_%'
order by column_name;
select conname,pg_get_constraintdef(oid) from pg_constraint
where conrelid='public.profiles'::regclass and contype='c';
select tgname,tgenabled,pg_get_triggerdef(oid) from pg_trigger
where tgrelid='public.profiles'::regclass and not tgisinternal;
select to_regclass('public.task_items'),to_regclass('public.task_occurrences'),
       to_regprocedure('days_private.days_active_user()'),
       to_regprocedure('public.days_task_write(uuid,integer,text,date,jsonb)'),
       to_regclass('public.friend_task_completions'),to_regclass('public.friend_unlocks');
```

character_revision은 직접 수정할 수 없어야 하며 나머지 여섯 설정 열은 수정 가능해야 한다. days_friend_updated가 활성 상태인지 확인한다. 기존 운영 데이터의 최초 반영 예정 건수는 다음 쿼리로 조회한다.

```sql
select (select count(*) from public.task_items where completed_at is not null) as singles,
       (select count(*) from public.task_occurrences where completed_at is not null) as instances;
```

### 사후 조회

```sql
select conname,pg_get_constraintdef(oid) from pg_constraint
where conrelid='public.profiles'::regclass and conname='profiles_character_id_check';
select tgname,tgenabled from pg_trigger
where tgname in ('days_friend_updated','days_friend_allowed','days_friend_single','days_friend_instance');
select relname,relrowsecurity,
  has_table_privilege('authenticated',oid,'SELECT') as readable,
  has_table_privilege('authenticated',oid,'INSERT,UPDATE,DELETE') as client_writes
from pg_class where oid in ('public.friend_task_completions'::regclass,'public.friend_unlocks'::regclass);
select tablename,policyname,cmd,qual from pg_policies
where schemaname='public' and tablename in ('friend_task_completions','friend_unlocks');
select proname,prosecdef from pg_proc where proname in
('award_friends','friend_occurs','friend_completed','friend_selection',
 'days_friend_collection','days_friend_seen','days_friend_retry_task');
select count(*) as credits from public.friend_task_completions where credited;
select character_id,count(*) as granted from public.friend_unlocks group by character_id;
with counts as (
 select user_id,count(*) n from public.friend_task_completions where credited group by user_id
), expected as (
 select user_id,id from counts cross join (values ('phoenix',10),('draco',30),('ghosty',50)) v(id,goal)
 where n>=goal
)
select count(*) as mismatches from expected e full join public.friend_unlocks u
 on e.user_id=u.user_id and e.id=u.character_id
where e.user_id is null or u.user_id is null;
```

허용 목록에 12종, 트리거 4개 활성, 신규 테이블 2개에서 RLS와 조회 권한 true, 직접 쓰기 false, 본인 SELECT 정책, 함수 7개, mismatches 0을 확인한다. 작업 중 다른 사용자의 완료가 없으면 첫 적용 직후 credits는 사전 집계 두 값의 합과 같다. 이후에는 취소·삭제 이력 때문에 현재 완료 건수와 다를 수 있다. SQL Editor의 관리자 조회만으로 앱 세션 권한 검증을 대체할 수 없다.

## 구현 원칙

- 기존 인증의 세션·사용자·프로필 확인 후에만 보호된 탭 트리가 만들어진다. 이메일과 Google 콜백은 같은 진입 절차를 쓴다. 기존에는 선택 ID가 있으면 미완료 계정도 지나쳤고 캐시가 없을 때 조회 오류를 표시하지 않았다. 같은 캐릭터 재선택도 저장하지 않았다. 이제 한 곳에서 로딩, 재시도, 선택, 탭을 분기한다. 미완료 여부는 character_onboarding_completed로만 정한다. 뒤로 가기로 완료되지 않는다. 건너뛰기는 기존 선택을 보존하고 새 캐릭터를 강제하지 않는다.
- 사용자별 기존 설정 캐시와 revision 비교를 유지한다. 로컬에 먼저 보관한 설정은 온라인에서 전송하며 충돌 시 기기와 계정 값을 사용자가 조정한다. 캐시도 없는 조회 실패에는 재시도와 로그아웃을 제공한다. Preview는 계정이나 보상을 만들지 않는다.
- 일반 항목은 미완료에서 완료로 바뀐 UPDATE만 집계한다. 반복 항목은 원본 ID와 최초 발생일로 식별한다. 가상 회차가 완료될 때 처음 생성되는 예외 행도 집계한다. friend_occurs가 반복 간격, 요일, 횟수, 종료일을 검사한다. 단건을 시리즈로 전환하며 복사된 완료는 credited=false로 예약해 추가 집계를 막는다.
- friend_task_completions의 사용자·원본·회차 키와 friend_unlocks의 사용자·캐릭터 키가 중복을 막는다. 사용자별 트랜잭션 잠금 후 최초 기록과 10·30·50회 보상을 같은 트랜잭션에서 처리한다. 완료 취소와 삭제로 보상을 회수하지 않는다. 계정 삭제 시 auth.users에 연결된 두 테이블을 함께 정리한다.
- 첫 적용 시 기존 완료 시각이 남아 있는 단건 및 독립 회차를 한 번만 가져온다. 취소 표시가 있어도 완료 시각이 보존된 과거 회차는 포함한다. 삭제되거나 완료 시각이 사라진 과거 기록은 추정하지 않는다. 최초 완료 이력이 없는 과거 데이터에서는 현재 남은 완료 시각을 사용한다.
- 클라이언트는 활성 세션에 속한 기록만 읽는다. days_friend_allowed가 미획득 선택을 직접 UPDATE하는 경우도 차단한다. days_friend_updated는 그대로 둔다. 수집 조회는 days_friend_collection, 안내 확인은 days_friend_seen, 연결 복구 후 완료 재전송은 days_friend_retry_task가 담당한다. 보상 지급은 DB 트리거만 수행한다.
- 할 일 저장에 성공하면 확정 수집 현황을 다시 읽는다. 통신 실패 시 할 일 본문을 디스크에 별도 저장하지 않고 현재 로그인 세션 메모리에만 보관한다. 동일 회차는 한 번만 대기한다. 연결 복구 후 소유자와 revision을 검사해 재전송하며 충돌 시 덮어쓰지 않는다. **프로세스 종료·로그아웃 시 서버 미확정 요청은 사라질 수 있다.** 재접속 후 할 일 상태를 확인한다.
- 서버 확정 기록만 잠금을 해제한다. 조회 실패 시 기존 세션의 확정값을 보존하고 최초 조회 실패는 미확인으로 표시한다. 새 로그인·앱 복귀·연결 복구·MY 재진입 시 재조회한다. 실시간 기기 간 방송은 사용하지 않는다. 이미 두 기기가 안내를 열어 둔 경우 동시 노출은 가능하다. 안내를 확인하면 서버에 기록하며 획득 자체는 안내와 무관하다.
- 선택 전 그리드는 별도 단색 실루엣과 익명 접근성 라벨을 쓴다. 앱에 포함된 자산 파일 자체는 분석할 수 있다. 수집한 친구만 앱과 기존 Android 브리지에 전달한다. 월간 렌더러와 다른 위젯별 표시 정책은 유지한다. 위젯은 12개 상태의 정적 타일만 쓴다.

## APK 호환성 확인

패키지 com.woobin96.days와 소스 versionCode 7을 유지했다. eas.json에 cli.appVersionSource는 명시되어 있지 않다. EAS 프로젝트, 소유자, 서명과 키는 변경하지 않았다. 새 네이티브 리소스는 다음 빌드부터 반영된다. 이번에는 APK를 생성하지 않았다.

다음 배포 때 먼저 기존 설치본의 코드를 확인하고 실제 사용할 빌드 환경에서 더 높은 코드를 지정한다. 아래는 Android SDK 도구가 PATH에 있고 기기를 연결한 경우의 PowerShell 예시다. 새 파일명은 실제 산출물에 맞춘다.

```powershell
adb shell dumpsys package com.woobin96.days | Select-String 'versionCode='
$installed = (adb shell pm path com.woobin96.days | Select-String 'base.apk' | Select-Object -First 1).Line
if (-not $installed) { throw '설치 경로를 확인하세요' }
adb pull ($installed -replace '^package:', '') ./installed-days.apk
apksigner verify --print-certs ./installed-days.apk
apksigner verify --print-certs ./new-days.apk
aapt2 dump badging ./new-days.apk | Select-String 'package:'
```

두 파일의 서명 인증서 SHA-256과 패키지명이 같고 새 코드가 높아야 업데이트 검증을 진행한다. 다르면 설치를 멈추고 기존 배포 경로의 키를 확인한다. 앱 삭제나 새 키 생성을 해결 방법으로 사용하지 않는다. 기기에서 APK 추출이 허용되지 않으면 설치한 경로의 원본 APK를 확보한다.

## 검증 기록

|첫 선택과 실루엣|Task 진행률|획득 안내|
|---|---|---|
|![선택 화면](secret-grid.png)|![할 일 9회 완료](secret-goal.png)|![두 번째 친구](secret-draco.png)|

로컬 Chrome에 Web 내보내기 결과물을 열고, 인증과 API 요청을 테스트용 응답 및 격리된 PostgreSQL로 연결해 캡처했다. 운영 데이터와 실제 기기는 사용하지 않았다.

|항목|확인 결과|
|---|---|
|기본 검사|TypeScript 통과, npm test 81건 통과. 변경 JS·TS 21개에 별도 ESLint 선택 규칙 및 Prettier 통과|
|이미지|기본 9종 원본 유지, 총 12종 × 12개 상태 × 4프레임. 576개 프레임의 정수 확대, 네이티브 첫 프레임 일치, 잠금 마스크의 단색·형태 검증 통과|
|로컬 DB|PGlite에서 사전·사후 SQL, 신규 파일 재실행, 51건 기존 자료 반영, 단건의 반복 전환, 완료 취소·재완료·삭제, 날짜별 반복, 기준값 전후, 직접 저장 차단, 계정 격리, 세션 철회, 탈퇴 시 기록 정리 통과|
|동시성|별도 PostgreSQL 16에 독립 연결 6개로 같은 할 일의 중복 완료와 다른 할 일의 동시 완료 확인. 9·10·11, 29·30·31, 49·50·51 구간별 확정 건수 및 획득 수 일치|
|모의 이메일 인증|회원가입·로그인, 캐시 없는 조회 실패와 재시도, 기존 선택 ID가 있으나 미완료인 경우의 재선택, 건너뛰기 후 재접속 통과|
|모의 수집 흐름|잠금 안내, 9회에서 통신 실패 후 보상 보류, 재연결 시 10회 지급과 10/30 표시, 3종 순차 공개, 나중에 선택과 직접 장착, 확인 후 재실행, 히든 이름 변경 통과|
|모의 회귀|기본 9종 선택·취소·이름 변경, 오프라인 설정 전송, 설정 충돌 처리, 표시 전환, 5개 탭과 320px 다크 화면 확인|
|빌드|Expo SDK 58 설정, Android·iOS·Web 번들 내보내기, 위젯 플러그인 재생성, Android 리소스·Kotlin 컴파일과 Robolectric API 35 테스트 11건 통과. 캐릭터 12종의 상태 타일, 기존 위젯 6종, 월간 연속 일정과 날짜 터치 회귀 포함|
|NOT TESTED|운영 Supabase 스키마와 데이터, 실제 이메일 및 Google OAuth, 실서버 Google Calendar·Push, 실제 다중 기기·재설치, One UI·재부팅·기기 회전·스크린 리더와 동작 줄이기, iOS 실기기, EAS·신규 APK 및 서명 일치|

### 재검사

저장소 루트에서 `npm.cmd run typecheck`, `npm.cmd test`를 실행한다. 앱 의존성에 SQL 시험 도구는 포함하지 않는다. 격리된 Windows 검사 환경에서는 아래와 같이 실행할 수 있다. PostgreSQL 도구는 한글 경로에서 초기화에 실패할 수 있어 영문 임시 경로를 사용한다. 동시성 검사는 새 로컬 DB를 만들고 루프백에서만 실행한 뒤 종료한다. 임시 DB 폴더에는 합성 자료만 남는다.

```powershell
$tools = Join-Path $env:TEMP ('days-qa-' + [guid]::NewGuid().ToString('N'))
npm.cmd install --prefix $tools --ignore-scripts --no-audit --no-fund @electric-sql/pglite@0.6.3 @embedded-postgres/windows-x64@16.16.0-beta.19 pg@8.23.1
node tests/sql/secret-friends.mjs $tools
node tests/sql/parallel-friends.mjs $tools
```

실기기에서는 시험 계정으로 이메일·Google 로그인, 기존 미완료 계정과 완료 계정 각각의 진입, 앱 종료 후 재접속, 기기 변경, 계정 전환, 잠금 라벨과 동작 줄이기, 위젯별 표시·숨김·재부팅을 확인한다. 두 기기에서 같은 항목을 완료하고 한 기기에서만 안내를 확인한 뒤 다른 기기를 다시 열어 서버 기록을 대조한다. 알림과 캘린더 동기화는 전용 시험 자료로 확인한다.

## 변경 파일 44개

- [README.md](../README.md)
- [app/(tabs)/_layout.tsx](../app/%28tabs%29/_layout.tsx)
- [assets/friends/draco-frames.png](../assets/friends/draco-frames.png)
- [assets/friends/draco-locked.png](../assets/friends/draco-locked.png)
- [assets/friends/draco.png](../assets/friends/draco.png)
- [assets/friends/ghosty-frames.png](../assets/friends/ghosty-frames.png)
- [assets/friends/ghosty-locked.png](../assets/friends/ghosty-locked.png)
- [assets/friends/ghosty.png](../assets/friends/ghosty.png)
- [assets/friends/phoenix-frames.png](../assets/friends/phoenix-frames.png)
- [assets/friends/phoenix-locked.png](../assets/friends/phoenix-locked.png)
- [assets/friends/phoenix.png](../assets/friends/phoenix.png)
- [docs/DAYS_FRIENDS.md](../docs/DAYS_FRIENDS.md)
- [docs/QA_CHECKLIST.md](../docs/QA_CHECKLIST.md)
- [docs/SECRET_FRIENDS.md](../docs/SECRET_FRIENDS.md)
- [docs/friends.png](../docs/friends.png)
- [docs/secret-draco.png](../docs/secret-draco.png)
- [docs/secret-goal.png](../docs/secret-goal.png)
- [docs/secret-grid.png](../docs/secret-grid.png)
- [plugins/days-widget/Dashboard.kt](../plugins/days-widget/Dashboard.kt)
- [plugins/days-widget/res/drawable-nodpi/days_friend_draco.png](../plugins/days-widget/res/drawable-nodpi/days_friend_draco.png)
- [plugins/days-widget/res/drawable-nodpi/days_friend_ghosty.png](../plugins/days-widget/res/drawable-nodpi/days_friend_ghosty.png)
- [plugins/days-widget/res/drawable-nodpi/days_friend_phoenix.png](../plugins/days-widget/res/drawable-nodpi/days_friend_phoenix.png)
- [scripts/friends.mjs](../scripts/friends.mjs)
- [src/features/account/Screen.tsx](../src/features/account/Screen.tsx)
- [src/features/friends/Secrets.tsx](../src/features/friends/Secrets.tsx)
- [src/features/friends/Settings.tsx](../src/features/friends/Settings.tsx)
- [src/features/friends/Sprite.tsx](../src/features/friends/Sprite.tsx)
- [src/features/friends/Store.tsx](../src/features/friends/Store.tsx)
- [src/features/friends/assets.ts](../src/features/friends/assets.ts)
- [src/features/friends/useCollection.ts](../src/features/friends/useCollection.ts)
- [src/features/friends/usePreferences.ts](../src/features/friends/usePreferences.ts)
- [src/features/task/Screen.tsx](../src/features/task/Screen.tsx)
- [src/features/task/Store.tsx](../src/features/task/Store.tsx)
- [src/services/friends/collection.ts](../src/services/friends/collection.ts)
- [src/services/friends/registry.ts](../src/services/friends/registry.ts)
- [src/services/friends/remote.ts](../src/services/friends/remote.ts)
- [src/services/friends/sync.ts](../src/services/friends/sync.ts)
- [src/services/task/repository.ts](../src/services/task/repository.ts)
- [supabase/migrations/202612240001_secret_friends.sql](../supabase/migrations/202612240001_secret_friends.sql)
- [tests/friends.test.mjs](../tests/friends.test.mjs)
- [tests/secret-friends.test.mjs](../tests/secret-friends.test.mjs)
- [tests/sql/parallel-friends.mjs](../tests/sql/parallel-friends.mjs)
- [tests/sql/secret-friends.mjs](../tests/sql/secret-friends.mjs)
- [tests/widget-native/java/MonthTest.java](../tests/widget-native/java/MonthTest.java)
