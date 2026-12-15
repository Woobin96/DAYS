# Phase 01 인증 연결 및 실계정 검증

현재 저장소에는 연결 코드와 마이그레이션이 있다. 배포 대상 Supabase 프로젝트와 Google Cloud 애플리케이션 설정은 소유자가 진행해야 한다. 개발용과 운영용 프로젝트를 구분한다.

## 1. Supabase와 환경 변수

1. [Supabase Dashboard](https://supabase.com/dashboard)에서 개발 프로젝트를 만든다. 조직과 리전을 고르고 DB 암호는 별도 관리한다.
2. **Connect** 또는 프로젝트 설정의 API Keys에서 Project URL과 `sb_publishable_`로 시작하는 Publishable Key를 확인한다. 두 값만 앱에서 사용한다. 서버 비밀 키, DB 암호 및 Google Secret은 넣지 않는다.
3. 저장소 루트에서 PowerShell로 `Copy-Item .env.example .env.local`을 실행한다. 기존 파일이 있으면 직접 두 항목만 갱신한다. EXPO_PUBLIC_SUPABASE_URL에 HTTPS 프로젝트 주소를, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY에 공개 키를 넣고 Metro를 다시 시작한다. 배포 시 빌드 환경에도 두 값을 등록한다. Expo 공개 변수는 번들에 포함된다.
4. SQL Editor에서 [프로필 마이그레이션](../supabase/migrations/202612150001_profiles.sql)을 대상 프로젝트에 한 번 실행한다. 이미 profiles 테이블이 있는 프로젝트는 먼저 스키마를 비교한다. Authentication의 사용자 ID, auth.sessions와 public.profiles의 관계, RLS 활성화 및 두 정책을 확인한다. Data API에 public을 노출하고 days_private는 노출하지 않는다.
5. Authentication → Providers에서 Email을 켜고 가입 허용과 Confirm email을 활성화한다. 최소 비밀번호 길이는 앱과 같은 8자, 재전송 간격은 60초로 맞춘다. 추가 강도 정책은 서버가 최종 판단한다. 가입 확인과 재설정 템플릿에는 기본 `{{ .ConfirmationURL }}` 링크를 사용한다. 외부 주소로 발송할 때는 SMTP 설정과 발송 한도를 확인한다.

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
