# DAYS 0.1.7 알림 V2

## 배포 순서

1. 운영 백업과 프로젝트 참조를 확인한다. Supabase SQL Editor에서 [before.sql](before.sql)을 실행한다. 기존 202612170001_notifications, 202612180001_dday_google, 202612190001_notice_options, 202612200001_notification_defaults 스키마와 실제 수동 변경을 대조한다. enabled, timed_minutes, default_clock, google, defaults_since 및 기존 함수가 없으면 [이전 설정](../NOTIFICATION_SETUP.md)을 먼저 확인한다. 자체 개인정보 설정이 추가된 환경은 hide_content에 대한 매핑을 먼저 검토한다. 기존 파일을 중복 실행하지 않는다.
2. SQL Editor에서 [202612280001_notification_v2.sql](../../supabase/migrations/202612280001_notification_v2.sql)을 한 번 실행한다. 기존 시간·활성 여부·명시적인 빈 offsets·발송 기록은 유지한다. 설정이 없는 계정은 권한 허용 후 첫 서버 기기 등록 시 활성 설정을 생성한다. 사용자가 명시적으로 끈 일정은 일괄 복원하지 않는다.
3. 기존 notifications 함수만 재배포한다. 기존 Vault, NOTIFICATION_CRON_SECRET, Expo와 FCM 자격 증명을 유지한다. Cron마다 내부에서 별도 시크릿을 검사하고 테스트 엔드포인트는 사용자 인증을 검사한다. 기존 1분 Cron을 다시 등록하지 않는다. Google Calendar 함수 배포는 필요 없다.
4. [after.sql](after.sql)을 SQL Editor에서 실행한다. enabled 기본 true, hide_content 기본 false, signed_in true, anonymous false, unique_index 존재, duplicate_routes 0을 확인한다. 기록 건수와 기존 설정 분포를 전후 대조한다. ADB 설치 전 이 브랜치에 포함된 [출석 선행 SQL](../attendance/README.md)도 확인한다.
5. 새 APK로 시험한다. 기존 공개 APK에는 V2가 없다. 로그인하고 권한을 허용한 뒤 active_routes와 jobs 상태를 다시 확인한다. 이전 앱도 서버 배포 시점부터 푸시 문구가 바뀐다. 제목이 잠금 화면에 노출될 수 있어 민감한 일정은 MY에서 알림 내용 숨기기를 켜거나 OS 미리보기를 끈다.

### Windows PowerShell

저장소 루트에서 해당 단계의 명령만 실행한다. Set-Clipboard는 복사만 한다. 가운데 명령은 운영 배포 승인을 받은 담당자만 PROJECT_REF를 교체해 사용한다.

```powershell
Get-Content -Raw -Encoding UTF8 docs/notification-v2/before.sql | Set-Clipboard
Get-Content -Raw -Encoding UTF8 supabase/migrations/202612280001_notification_v2.sql | Set-Clipboard
npx.cmd supabase functions deploy notifications --no-verify-jwt --project-ref PROJECT_REF
Get-Content -Raw -Encoding UTF8 docs/notification-v2/after.sql | Set-Clipboard
```

### 복구

SQL 실행 중 실패하면 같은 세션에서 rollback 후 사전 점검 결과를 대조한다. 커밋 후 장애 시 신규 배포를 중지하고 기존 notifications 코드를 복원한다. 기존 RPC는 유지된다. 신규 기본값을 되돌려야 하면 SQL Editor에서 `alter table public.notification_preferences alter column enabled set default false;`를 실행한다. 기존 행에는 영향이 없다. 구버전 함수는 추가 중복 방지 키를 인식하지 않으므로 발송 이력을 먼저 검토한다. 기록, 기기, 신규 컬럼은 삭제하지 않는다.

## 처리 흐름

- 기존 MY 수동 요청과 별도 서버 선택에 의존하던 흐름을 앱 초기화 후 활성 프레임에서 시작한다. 인증 콜백은 건너뛴다. Android 13 이상에서 Expo SDK 58이 최초 미결정을 denied로 반환할 수 있어 Config Plugin으로 기존 Expo 요청 이력을 읽는다. OS 권한과 요청 가능 여부, 로컬 이력을 확인한다. SDK 변경 시 asked 키와 시스템 팝업을 다시 검사한다. Android 12 이하는 설정 상태만 조회한다. iOS는 배너·소리·배지를 요청하며 웹에서는 시스템 팝업을 호출하지 않는다.
- 로그인 후 Expo 토큰을 활성 세션과 연결한다. days_notice_route는 UID를 검사하고 세션과 토큰 잠금을 사용한다. 같은 토큰의 재등록 시 최초 등록 시각을 보존한다. 로그아웃과 권한 철회 시 비활성화하고 계정 이전 시 이전 토큰을 폐기한다. 기존에 기기 예약을 명시한 설치본은 MY에서 서버 푸시로 전환할 수 있다. 로컬 예약은 다른 기기에서 변경한 일정이 다음 동기화 전까지 남을 수 있다.
- 신규 일정은 별도 규칙을 쓰지 않고 최신 계정 설정을 상속한다. 서버 저장된 DAYS·Google 원본과 반복 예외로 매분 발송 대상을 계산한다. 다일 일정은 시작 기준이다. 기본 10분 전, 종일 09:00이다. 저장할 때 이미 지난 시각은 즉시 소급 발송하지 않는다. 예를 들어 14시 일정의 10분 전 알림을 13시 55분에 등록하면 건너뛴다. 기존 Cron 지연 허용 창은 10분이다. Google 자체 알림은 별도다.
- 발송 후보만 최근 설정과 원본, 대상 기기를 재조회한다. 예전에는 실제 제목을 조회해도 Expo 요청 시 고정 문구를 넣었다. 이제 title에 최대 160자, body에 사용자 시간대와 발송 시점 기준 남은 분을 넣는다. 탭하면 history UUID를 로그인 UID와 함께 조회하고 해당 발생일을 연다. 삭제·접근 실패 시 캘린더와 안내를 표시한다.
- 단일 알림은 발생 키와 기존 예약 시각, 기기별 작업 고유 키로 중복을 제한한다. 여러 사용자 지정 시각은 개별 유지한다. 전송 직후 응답이 유실되면 중복 방지를 위해 무조건 재전송하지 않는다. 전송된 알림은 회수할 수 없다. Rate limit 재시도, 15분 이후 Receipt 조회, 무효 기기 비활성화를 구분한다. HTTP 200, ticket, accepted 모두 실기기 수신 증거가 아니다.

## QA

| 설정 | 320px 다크 | 일정 등록 |
| --- | --- | --- |
| ![설정](settings.png) | ![다크](small.png) | ![일정](event.png) |

Chrome 모의 계정 캡처다. Web은 앱 내 알림 센터만 지원한다.

- PASS · TypeScript, 변경 TypeScript 및 테스트 ESLint, npm test 87개, Deno check, Expo 3개 플랫폼 export, Android ARM64 release, apksigner, zipalign 16KB, POST_NOTIFICATIONS 및 앱 번들 확인.
- PASS · 임시 PGlite에서 SQL 재실행, 등록·해제, 세션 격리와 이전, 여러 기기, 설정 보존과 변경, 빈 규칙, 발생 키 충돌, 점검 SQL을 확인했다. cron.job은 모의 테이블을 사용했다. Node 24 이상에서 `node tests/sql/notification-v2.mjs <PGlite 설치 경로>`로 재현한다.
- PASS · `node tests/sql/notification-dispatch.mjs`는 실제 Edge 코드를 모의 HTTP로 실행한다. 최신 제목, 남은 시간, 중복, 취소, 내용 숨김, Ticket 및 Receipt와 무효 토큰을 검사한다.
- NOT TESTED · 운영 DB·Cron·Expo·FCM·APNs, Android/iOS 실제 권한 팝업과 기기 수신, 화면 잠금·폴드·재부팅, 실계정 Google 동기화와 푸시 터치. iOS 네이티브 빌드는 수행하지 않았다.

실기기에서는 신규 설치와 기존 설치를 각각 확인한다. 앱 데이터를 지우지 말고 별도 시험 기기를 사용한다. 15분 뒤 일정, 종일 일정, 반복 예외와 Google 시험 일정을 이용해 제목 수정·시간 이동·삭제, 계정 전환과 설정에서 권한 철회 후 복귀를 시험한다. 앱 실행 중·백그라운드·일반 종료·잠금 상태에서 실제 표시와 터치 후 상세 이동을 기록한다. Android 강제 중지, 절전, 채널 차단, 기기 오프라인은 일반 종료와 구분한다.
