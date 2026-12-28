# Phase 08 배포와 검증

0.1.7부터 [알림 V2 적용 안내](notification-v2/README.md)를 함께 확인하세요. 아래 수동 서버 전환과 테스트 메뉴 설명은 이전 버전 기준입니다.

0.1.2부터 기기와 서버 테스트를 구분한다. 0.1.1은 GitHub 배포본과 EAS 빌드의 화면 및 서명이 서로 다르다. GitHub 0.1.1은 알림 모듈이 없고 이전 EAS 0.1.1은 테스트 버튼이 없다. 운영 적용 전에 별도 테스트 프로젝트·계정으로 검증한다.

## 1. Supabase

1. 프로젝트와 백업을 확인한다. SQL Editor에서 적용 이력을 대조한다. 새 DB라면 supabase/migrations의 profiles → calendar → dday → tasks → my_privacy → google_calendar 순으로 선행 SQL을 적용한다. [Google 설정](GOOGLE_CALENDAR_SETUP.md)도 유지한다. 이미 적용한 파일은 재실행하지 않는다.
2. [202612170001_notifications.sql](../supabase/migrations/202612170001_notifications.sql)을 한 번 실행한다. 다섯 테이블의 RLS, RPC, 문서 초안 추가를 확인한다. 기존 앱과 병행할 때는 약관 버전과 재동의 정책을 출시 전에 검토한다.
   이어서 [202612190001_notice_options.sql](../supabase/migrations/202612190001_notice_options.sql)을 한 번만 적용한다. 기존 DAYS 운영 프로젝트는 2026-12-19에 적용했으므로 재실행하지 않는다. 기존 Cron도 중복 등록하지 않는다.
3. Dashboard → Edge Functions → Secrets에 긴 무작위 비밀값을 NOTIFICATION_CRON_SECRET으로 저장한다. Expo의 푸시 보안을 사용한다면 EXPO_ACCESS_TOKEN도 설정한다. SUPABASE_URL과 SUPABASE_SERVICE_ROLE_KEY는 서버 런타임 기본값이다. 앱이나 Git에 복사하지 않는다.
4. Vault에 days_project_url(프로젝트 HTTPS URL, 끝의 슬래시 제외), days_notification_secret(NOTIFICATION_CRON_SECRET과 동일한 값)을 만든다. 프로젝트 참조 ID를 아래 PROJECT_REF에 넣고 루트에서 실행한다.

```powershell
npx.cmd supabase login
npx.cmd supabase functions deploy notifications --no-verify-jwt --project-ref PROJECT_REF
npx.cmd supabase functions deploy google-calendar --project-ref PROJECT_REF
```

notifications 루트는 서버 전용 POST로 자체 Bearer 비밀값을 검증한다. notifications/test는 Supabase 세션을 검증해 현재 사용자·세션의 활성 기기로만 고정 문구를 전송한다. 사용자가 보낸 토큰, 수신자 및 본문은 무시한다. 등록 기기당 1분 간격이며 테스트는 방해 금지 시간을 건너뛴다. 이 옵션을 google-calendar에 붙이지 않는다. 기존 Google 함수는 신규 원격 일정 ID 반환을 위해 다시 배포한다.

5. [notifications-cron.sql](../supabase/notifications-cron.sql)을 SQL Editor에서 실행한다. Cron과 pg_net 사용 권한이 필요하다. Dashboard Cron에서 days-notifications가 매분 실행되는지 확인한다. 함수 로그의 HTTP 상태와 반환 errors, 아래 집계를 함께 확인한다. 스케줄 중지 시 앱 내 이력과 원격 발송이 멈추지만 기기에 이미 예약된 알림은 남는다.

```sql
select status, count(*) from public.notification_jobs group by status;
select status_code, created from net._http_response order by created desc limit 10;
-- 필요할 때만 스케줄 해제
-- select cron.unschedule('days-notifications');
```

403이면 Vault와 함수 비밀값을 대조한다. 500이면 스키마, RPC 권한, Expo 응답을 점검한다. 토큰과 Authorization 헤더를 출력하지 않는다.

## 2. Expo와 기기

- npm.cmd ci 후 npx.cmd eas-cli login을 실행한다. app.config.ts의 기존 owner와 extra.eas.projectId를 사용한다. 기존 EXPO_PUBLIC_SUPABASE_URL 및 EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY도 두 환경에 필요하다.
- Android는 Firebase에 com.woobin96.days를 등록한다. google-services.json을 EAS의 **파일형** 환경변수 GOOGLE_SERVICES_JSON에 올린다. 로컬 네이티브 빌드라면 같은 변수에 파일 경로를 지정한다. FCM v1 서비스 계정 키는 EAS Credentials의 Android 푸시 자격 증명으로만 등록한다. 기존 설치본을 업데이트하려면 이전 서명 키와 버전 코드를 확인한다.
- iOS는 같은 번들 ID의 Apple Developer App ID에서 Push Notifications를 켜고 EAS Credentials에서 APNs 키와 프로비저닝을 구성한다. 내부 배포용 기기는 npx.cmd eas-cli device:create로 등록한다. Apple 계정 권한이 필요하다.
- 아래 명령에서 대상 플랫폼을 선택한다. 설정 변경 후 새 바이너리를 설치한다. Expo Go로 원격 전달을 판정하지 않는다.

```powershell
npx.cmd eas-cli credentials
npx.cmd eas-cli build --platform android --profile preview
npx.cmd eas-cli build --platform ios --profile preview
```

## 3. 실기기 체크리스트 · 미검증

1. 로그인 → MY → 알림 설정 → 전체 알림을 켠다. Android 13 이상과 iOS에서 허용·거부를 각각 시험한다. 거부 후 반복 팝업 없이 기기 설정에서 복구하는지 확인한다.
2. 기기 테스트 알림을 눌러 실제 알림창과 앱 수신 문구를 확인한다. 이 기기에서 서버 푸시 사용을 켜고 서버 푸시 테스트를 실행한다. Expo 접수만으로 수신 성공을 판단하지 않는다. 오류 시 로그인 세션, 기기 등록과 EAS FCM v1 자격 증명을 확인한다. 기본 알림 시간은 이후 만드는 규칙의 초기값이다. 전체 알림만 켜면 모든 일정에 자동으로 알림이 생기지는 않는다.
3. 서버 푸시를 끄고 Calendar에 10분 뒤 일정을 만든다. 5분 전과 시작 시각을 선택한다. 수정·삭제 후 이전 알림이 사라지는지, 반복·종일·시간대·Google 동기화 변경이 반영되는지 확인한다. D-Day 사용자 지정 시각, Task 완료와 복원도 시험한다.
4. 포그라운드·백그라운드·일반 종료·재부팅·비행기 모드에서 수신과 상세 이동을 확인한다. 로그인 전 링크, 삭제된 항목, 전체 읽음, 아이콘 배지, 방해 금지 시간도 확인한다. 앱 내 이력은 서버 처리 후 새로고침 시 나타난다.
5. 같은 계정의 두 번째 기기에서 서버 푸시를 켜고 새 일정을 만든다. 기기별 한 번만 울리는지, 작업이 ticket에서 accepted 또는 failed로 바뀌는지 확인한다. 로그아웃, 계정 변경, 탈퇴, 토큰 만료 후 이전 계정 알림이 없는지 확인한다.
6. Android는 채널과 배터리 최적화, iOS는 집중 모드와 알림 설정이 우선한다. 정확한 알람 특별 권한을 요구하지 않는다. 절전·강제 중지·제조사 제한·재부팅·네트워크 단절 시 정시 수신은 보장되지 않는다. 서버 푸시는 Cron 지연과 제공자 정책 영향을 받는다. 배지는 앱 재동기화 시 미확인 수로 보정한다. 앱을 오래 열지 않으면 로컬 큐가 소진될 수 있다.

[예약·중복 방지와 제한](NOTIFICATION_ARCHITECTURE.md) · [Expo 설정](https://docs.expo.dev/push-notifications/push-notifications-setup/) · [Expo 발송 결과](https://docs.expo.dev/push-notifications/sending-notifications/) · [Supabase Cron](https://supabase.com/docs/guides/functions/schedule-functions)

## 기존 일정 기본 알림

202612200001_notification_defaults.sql은 기존 days_notice_sources RPC를 갱신한다. 전체·종류별 설정이 켜져 있으면 개별 규칙이 없는 기존 기록도 조회한다. 개별 규칙의 빈 offsets는 알림 없음으로 유지한다. Google은 선택된 캘린더와 캐시된 발생 건만 사용하고 DAYS 디데이·일정 사본은 제외한다. 시간 지정 일정은 기본 10분 전, 종일·디데이·날짜만 있는 할 일은 기본 현지 09시에 예약한다. 새 설정 적용 이전 시점은 defaults_since로 제외한다.

앱과 Cron은 같은 RPC를 조회한다. 기기 예약 모드는 OS 권한과 채널 확인 후 미래 예약을 갱신하고, 서버 푸시 모드는 매분 활성 사용자·세션·기기를 확인해 발송한다. 예정된 미래 건은 원본에서 계산하므로 변경·삭제 후 다음 조회에 반영된다. 사용자별 방해 금지 시간과 반복 비활성화를 존중한다. 앱을 종료한 뒤의 서버 발송은 기기의 기존 등록 및 Cron에 의존한다.

실기기에서는 MY → 알림 설정에서 전체 알림, 권한과 서버 푸시 등록을 확인하고 서버 푸시 테스트를 누른다. 접수, Expo 영수증, Android 알림창 실제 표시를 각각 기록한다. 등록한 시험 기기로 앱을 닫고 미래 시각에 예약한 종일 일정, 10분 전 일정, 반복 변경·삭제 및 명시적 알림 없음도 확인한다. 앱 강제 중지와 일반 백그라운드 상태는 구분한다. 실패 조사는 notification_jobs의 status/result와 Edge Function 오류 분류를 사용하며 토큰이나 인증 헤더를 기록하지 않는다.
