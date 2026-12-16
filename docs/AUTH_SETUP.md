# DAYS Supabase 연결 및 실계정 검증

현재 저장소에는 연결 코드와 마이그레이션이 있다. 배포 대상 Supabase 프로젝트와 Google Cloud 애플리케이션 설정은 소유자가 진행해야 한다. 개발용과 운영용 프로젝트를 구분한다.

## 1. Supabase와 환경 변수

1. [Supabase Dashboard](https://supabase.com/dashboard)에서 대상 프로젝트를 선택한다. 개발용과 운영용을 혼동하지 않도록 Project URL을 비교한다.
2. **Connect** 또는 프로젝트 설정의 API Keys에서 Project URL과 `sb_publishable_`로 시작하는 Publishable Key를 확인한다. 두 값만 앱에서 사용한다. 서버 비밀 키, DB 암호 및 Google Secret은 넣지 않는다.
3. 저장소 루트에서 PowerShell로 `Copy-Item .env.example .env.local`을 실행한다. 기존 파일이 있으면 직접 두 항목만 갱신한다. EXPO_PUBLIC_SUPABASE_URL에 HTTPS 프로젝트 주소를, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY에 공개 키를 넣고 Metro를 다시 시작한다. 배포 시 빌드 환경에도 두 값을 등록한다. Expo 공개 변수는 번들에 포함된다.
4. 아래 순서에 따라 SQL Editor에서 필요한 마이그레이션만 적용한다. Data API에 public을 노출하고 days_private는 노출하지 않는다.
5. Authentication → Providers에서 Email을 켜고 가입 허용과 Confirm email을 활성화한다. 최소 비밀번호 길이는 앱과 같은 8자, 재전송 간격은 60초로 맞춘다. 추가 강도 정책은 서버가 최종 판단한다. 가입 확인과 재설정 템플릿에는 기본 `{{ .ConfirmationURL }}` 링크를 사용한다. 외부 주소로 발송할 때는 SMTP 설정과 발송 한도를 확인한다.

### 로그인 화면에서 설정 오류가 날 때

- Expo는 DAYS 루트의 `.env.local`을 읽는다. 다른 폴더에 있는 파일과 `.env.example`은 자동 적용되지 않는다. 기존 셸 변수와 다른 .env 파일의 중복 정의를 확인한다. Git에서는 `.env*` 중 예제만 추적한다.
- `src/services/auth/client.ts`는 두 변수를 `process.env.EXPO_PUBLIC_…` 형태로 직접 참조한다. Project URL은 경로가 없는 HTTPS 주소다. 기존 `ANON_KEY`나 JWT를 쓰는 경로는 없다. Secret key, service_role, DB 비밀번호를 공개 변수에 넣지 않는다.
- Web에서는 HTTPS 또는 localhost로 접속한다. 일반 HTTP LAN 주소는 보안 컨텍스트 검사를 통과하지 못한다. 개발 Preview는 설정을 사용할 수 없을 때만 제공하며 세션과 원격 저장을 사용하지 않는다.
- Metro를 종료하고 `npm.cmd run web -- --localhost --port 8096 --clear`로 다시 시작한 뒤 브라우저에서 전체 새로고침한다. 설정 안내가 사라져도 서버 로그인과 DB 저장은 별도로 검증한다.

### SQL Editor 적용 순서

다음 읽기 전용 쿼리로 대상 DB를 먼저 확인한다. 테이블이 일부만 있거나 기존 정의가 다르면 재실행을 멈추고 차이를 비교한다. 두 파일 모두 트랜잭션 단위이며 반복 실행용이 아니다. 초기화나 기존 테이블 삭제는 필요 없다.

```sql
select to_regclass('public.profiles') as profiles,
       to_regprocedure('days_private.days_active_user()') as session_check,
       to_regclass('public.calendars') as calendars,
       to_regclass('public.event_categories') as categories,
       to_regclass('public.events') as events,
       to_regprocedure('public.days_event_page(date,date,text,uuid)') as read_rpc,
       to_regprocedure('public.days_write_event(uuid,integer,text,date,jsonb)') as write_rpc;

select t.tablename, t.rowsecurity, p.policyname, p.roles, p.cmd, p.qual, p.with_check
from pg_tables t left join pg_policies p using (schemaname, tablename)
where t.schemaname = 'public'
  and t.tablename in ('profiles', 'calendars', 'event_categories', 'events')
order by t.tablename, p.policyname;
```

1. **Phase 01** [202612150001_profiles.sql](../supabase/migrations/202612150001_profiles.sql) 전체를 한 번 실행한다. auth.users에서 프로필을 만들고 기존 사용자도 보강한다. days_private.days_active_user()는 auth.uid()와 JWT의 session_id를 auth.sessions에서 대조한다. 본인의 프로필만 읽고 닉네임과 아바타만 수정할 수 있다.
2. **Phase 02** 별도 SQL이 없다.
3. **Phase 03** [202612150002_calendar.sql](../supabase/migrations/202612150002_calendar.sql) 전체를 한 번 실행한다. 앞의 세션 함수가 필요하다. 기존·신규 사용자의 개인 calendars와 기본 event_categories를 준비한다. events는 사용자 ID를 포함한 외래 키로 캘린더·분류·부모 일정에 연결된다. 분류 삭제 시 category_id만 비우는 문법은 PostgreSQL 15 이상이 필요하다.

다시 조회해 네 테이블 모두 RLS가 켜졌는지 확인한다. 익명 권한은 제거되며 개인 캘린더는 본인 조회, 분류는 본인 조회·색상 변경과 사용자 분류 추가·삭제만 허용한다. 일정은 본인의 쓰기 가능한 개인 캘린더에서만 CRUD가 가능하다. days_event_page와 days_write_event는 호출자 권한으로 실행한다. SQL Editor 관리자 조회만으로는 실제 사용자 간 격리를 판정할 수 없다.

Data API의 [PGRST205](https://docs.postgrest.org/en/stable/references/errors.html)는 요청한 테이블을 찾지 못했다는 뜻이다. SQL에서 테이블이 확인되면 대상 프로젝트, Data API의 public 노출과 스키마 캐시를 확인한다. 익명 접근을 허용하거나 RLS를 끄지 않는다.

### 빌드별 환경 변수 전달

|환경|동일한 공개 변수 두 개를 전달하는 위치|변경 후 조치|
|---|---|---|
|Local Expo 및 Web 개발|DAYS/.env.local 또는 Expo 실행 프로세스|Metro 재시작과 전체 새로고침|
|정적 Web|export 실행 환경|다시 export하고 배포|
|Android APK|로컬 릴리스 번들 생성 환경 또는 EAS 빌드 환경|기존 번들에 포함된 값은 바뀌지 않는다. APK 재빌드·재설치|
|EAS Build|Expo 프로젝트의 development, preview, production 환경에 각각 등록하고 eas.json의 해당 build 프로필에 environment 지정|대상 프로필 재빌드|
|GitHub Actions|Settings → Secrets and variables → Actions → Variables에 등록 후 빌드 job의 env에 아래처럼 연결|빌드 재실행. EAS 원격 빌드는 별도로 EAS 환경 설정 필요|

```yaml
env:
  EXPO_PUBLIC_SUPABASE_URL: ${{ vars.EXPO_PUBLIC_SUPABASE_URL }}
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: ${{ vars.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY }}
```

저장소에 eas.json과 Actions 워크플로는 아직 없다. Git이 제외하는 로컬 파일은 원격 환경으로 자동 전달되지 않는다. [Expo 공개 변수](https://docs.expo.dev/guides/environment-variables/) · [EAS 환경](https://docs.expo.dev/eas/environment-variables/) · [GitHub Actions 변수](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-variables)

## 2. Redirect 등록

Authentication → URL Configuration에서 Site URL을 해당 환경의 Web 주소로 설정하고 Redirect URLs에 아래 경로를 **각각** 추가한다. 운영 예시는 실제 HTTPS 도메인으로 바꾼다. 개발 서버 포트를 변경하면 허용 목록도 변경한다. 앱의 Web 콜백은 현재 origin 기준이다.

|환경|Google 및 가입 확인|비밀번호 재설정|
|---|---|---|
|로컬 Web|`http://localhost:8096/auth/callback`|`http://localhost:8096/auth/recovery`|
|운영 Web|`https://<서비스 도메인>/auth/callback`|`https://<서비스 도메인>/auth/recovery`|
|Android·iOS|`days://auth/callback`|`days://auth/recovery`|

네이티브 스킴은 brand.json의 days다. 개발·운영 프로젝트에서 각 환경용 빌드만 설치해 테스트한다. 스킴이 같은 두 빌드를 한 기기에 동시에 설치하면 라우팅이 모호해질 수 있다. 운영 시 도메인 소유권을 확인하는 App Links와 Universal Links도 검토한다.

Web 호스트는 직접 접근한 /auth/callback, /auth/recovery 및 나머지 앱 경로를 index.html로 전달해야 한다. 외부 리다이렉트로 쿼리를 전달하지 않는다. 프록시·분석·오류 수집기에서 인증 URL의 쿼리를 기록하지 않고 Referrer-Policy를 no-referrer로 지정한다. HTTPS와 localhost에서 테스트한다.

## 3. Google Cloud

1. [Google Auth Platform](https://console.cloud.google.com/auth/overview)에서 대상 프로젝트를 선택한다. Branding에서 DAYS 앱명과 지원·연락 이메일, 필요한 도메인을 설정한다.
2. Audience에서 대상 사용자를 지정하고 외부 테스트 모드에서는 Test users에 사용할 계정을 추가한다. Data Access는 기본 신원 정보 openid, email, profile만 사용한다. Calendar 범위는 요청하지 않는다.
3. Supabase Authentication → Providers → Google에서 프로젝트의 Callback URL을 복사한다. 일반적으로 `https://<project-ref>.supabase.co/auth/v1/callback`이다.
4. Google Auth Platform → Clients에서 **Web application** 유형 OAuth 클라이언트를 만든다. Authorized redirect URIs에 3번 주소를 정확히 입력한다. 브라우저 기반 Supabase 흐름을 Android와 iOS도 공유한다.
5. Google Client ID와 Secret을 Supabase의 Google Provider 설정에만 입력하고 활성화한다. 환경별로 별도 클라이언트를 사용한다. [Supabase Google 로그인 문서](https://supabase.com/docs/guides/auth/social-login/auth-google)

## 4. 실행과 실제 테스트

- Web은 `npm.cmd ci` 후 `npm.cmd run web -- --localhost --port 8096`으로 실행한다. 최초 진입은 로그인이다. 설정 누락 시 개발 빌드에서만 Preview Mode가 보인다.
- Android는 호환 JDK와 Android SDK, JAVA_HOME, ANDROID_HOME, 실행 중인 기기를 준비한다. `npx.cmd expo run:android`로 앱 스킴과 SecureStore 플러그인이 포함된 디버그 앱을 만든다. `adb shell am start -a android.intent.action.VIEW -d "days://auth/callback" com.woobin96.days`로 잘못된 코드 안내까지 확인한다. 실제 코드를 명령줄에 넣지 않는다.
- iOS는 macOS 및 Xcode에서 `npx expo run:ios`로 설치한다. Expo Go로 커스텀 스킴 검증을 대체할 수 없다. EAS Development Build가 필요하면 `npx expo install expo-dev-client` 후 [빌드 절차](NATIVE_BUILD_GUIDE.md)를 따른다.
- 새 이메일로 가입 후 인증 전 로그인 차단, 60초 후 재발송, 최신 메일의 인증 링크, Today와 MY의 실제 정보를 확인한다. **메일을 요청한 기기·브라우저 프로필에서 링크를 연다.** PKCE 검증값이 없거나 새 인증 요청으로 바뀌면 다시 요청한다.
- 비밀번호 찾기에서 메일을 요청하고 링크로 변경한다. 링크 재사용 거부, 이전 비밀번호 실패, 새 비밀번호 성공, 다른 기기 세션 종료를 확인한다. Google로 계속하기에서 계정 선택, 취소, 성공 및 Calendar 미연결 표시를 확인한다.
- 앱 종료·재시작, 네트워크 차단·복구, 서버 세션 철회, 로그아웃과 뒤로가기를 검증한다. 서로 다른 브라우저 프로필의 A·B 계정으로 자기 프로필 조회·수정만 허용되는지 검사한다. A가 B의 ID를 필터로 조회·수정하면 반환 행이 0개여야 한다. 관리자 권한 SQL Editor의 조회 결과는 사용자 RLS 검증에 쓸 수 없다.

[PKCE 제약](https://supabase.com/docs/guides/auth/sessions/pkce-flow) · [메일 템플릿](https://supabase.com/docs/guides/auth/auth-email-templates) · [Google 버튼 원본](https://developers.google.com/identity/images/g-logo.png)
