# DAYS 0.2.8 · Calendar와 FRIENDS 알림

기준 브랜치는 feature/days-full-redesign의 19da3a5. 작업 브랜치는 feature/days-calendar-friends-push. [Calendar 화면과 CAL 판정](calendar.md) · [FRIENDS 예시 PNG](push.png) · [12종 및 끄기 미리보기](preview.html). HTML은 저장소에서 로컬로 열 수 있다. 알림 예시는 레이아웃 설명용이고 OS 수신 증거가 아니다.

## 구현과 배포 경계

- Expo 58.1.4, expo-notifications 58.1.12. 기존 profiles.character_id와 character_enabled를 수신자 ID로 조회한다. FRIENDS의 기존 revision 동기화가 서버에 반영된 뒤 다음 발송 처리부터 바뀐다. 기기 로컬에만 있는 변경은 반영되지 않는다. 한 번의 Cron 처리에서 수신자마다 한 번만 읽는다. 이전 알림을 갱신하지 않는다.
- 기본 9종과 숨겨진 3종의 기존 정지 PNG를 4배 정수 확대했다. scripts/friends-push.mjs로 재생성한다. 출력은 public/friends-push/v1의 투명 128×128 PNG 12개다. 알림 URL은 고정된 공개 이미지 이름만 사용한다. 사용자·일정 정보, 서명, 쿼리를 넣지 않는다. 캐릭터 선택 권한은 기존 FRIENDS에서 관리한다.
- MY → 알림 설정의 FRIENDS 캐릭터 표시는 notification_preferences.show_friend에 저장하며 기본 ON이다. 전체 알림과 분리한다. 표시만 변경한 경우 기존 check_pref 트리거가 바꾼 changed 시각을 원래 값으로 유지해 plan의 발송 기준이 이동하지 않게 했다. RLS와 Storage 정책은 유지한다. 마이그레이션 전에 새 토글 저장은 지원되지 않는다.
- profiles 조회는 원본 재검증과 병행하며 300ms 후 중단한다. 조회 실패, ID 누락·불일치, 전역 캐릭터 비활성화, 설정 OFF, 미지원 ID, 정적 호스트 미설정, 구 DB에서는 이미지 필드를 생략한다. 이미지 재시도, 추가 발송, 서버 다운로드, 로컬 재발송은 없다. 기기 예약 모드는 기존 텍스트 그대로다.
- 기존 발송 대상인 개인·Google 일정, D-Day, Task, ROUTINE, TOGETHER와 서버 진단에만 적용했다. 기존 plan/occurs 계산, Google 원본, 채널, 토큰 등록, 사운드, 진동, 배지, 방해 금지, 우선순위, TTL, Cron, 중복 방지, History, Receipt, 링크는 유지한다. 보안과 계정 알림은 변경하지 않았다.

## Payload 비교

기존 예약 발송 예시에서 식별자는 대체했다. sound와 badge는 기존 환경설정에 따른다.

```json
{
  "to": "<device>",
  "title": "프로젝트 주간 회의",
  "body": "오전 10:00 · 10분 후 시작해요.",
  "data": {"user_id":"<recipient>","history":"<history>","kind":"calendar","source":"<source>","day":"2027-01-01","url":"days://notification?history=<history>"},
  "priority": "high",
  "channelId": "<existing-channel>",
  "sound": "default",
  "badge": 1,
  "ttl": 300
}
```

이미지 지원 시 추가되는 최상위 속성은 아래 두 개다. 실제 토큰과 본문은 기록하지 않는다.

```json
{
  "richContent": {"image":"https://static.example.org/friends-push/v1/momo.png"},
  "mutableContent": true
}
```

[Expo 발송 사양](https://docs.expo.dev/push-notifications/sending-notifications/)과 [SDK 58 알림 API](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/)를 확인했다. Android는 설치 SDK의 RemoteNotificationContent → DownloadImage → ExpoNotificationBuilder.setLargeIcon을 사용한다. 기본 Small Icon은 유지된다. SDK의 비트맵 다운로드가 실패하면 이미지 없이 빌드한다. 연결과 읽기 제한이 각각 8초여서 느린 네트워크에서는 표시가 늦어질 수 있다. 제조사나 OS의 위치·표시 여부는 강제할 수 없다. APK에 새 Android 네이티브 코드는 없다.

iOS는 [Expo 예제](https://github.com/expo/expo/pull/36202)와 [Apple 서비스 확장 규약](https://developer.apple.com/documentation/usernotifications/modifying-content-in-newly-delivered-notifications)에 따라 body._richContent.image의 경로에서 패키지 리소스를 찾는다. 플러그인이 DaysFriendsService 타깃과 PNG를 생성한다. 별도 다운로드 없이 임시 복사본으로 UNNotificationAttachment를 만들고, 오류와 시간 만료 시 원문을 한 번 반환한다. [EAS 확장 등록](https://docs.expo.dev/build-reference/app-extensions/)과 별도 프로비저닝이 필요하다. 서비스 확장이 없는 구버전의 iOS에서는 텍스트 알림을 사용한다.

## 검증 기록

| 구분 | 판정 | 범위 |
|---|---|---|
| 앱 TypeScript, 단위 테스트 | P | npm run typecheck, npm test 150/150 |
| Edge Function | P | Deno 2.9.10 check, deno.json과 로컬 npm 모듈 사용. tests/sql/notification-dispatch.mjs 모의 RPC·Expo 발송 |
| DB | P | PGlite 0.6.4에서 tests/sql/notification-v2.mjs. 기본값, 표시만 갱신, 기기 이전, 소유자 격리, 세션 만료, 중복 키 검증 |
| Metro | P | Android·iOS 각각 Hermes 번들 1개. 운영 환경변수 제외 |
| iOS 구성 | P | Expo 템플릿에 플러그인을 두 번 적용 후 파싱. 대상 하나, embed 단계, PNG 12개 확인 |
| Calendar | P | Preview의 390×844 화면에서 4·5·6주 월간 셀을 28·35·42개로 확인. 320×640에서 +2를 눌러 day와 세 제목 확인 |
| 로그인·가입, Google 동기화, Calendar CRUD | N/T | 정책·날짜·동기화 단위 테스트 통과. 실제 계정·서버 쓰기는 미검증 |
| D-Day, To-Do, ROUTINE, TOGETHER, FRIENDS | P | 기존 도메인·선택·획득·모의 발송 테스트 한정 |
| 통합 Picker, 인트로, Liquid GNB, 위젯, 테마 | P | 기존 계산·상태·구성 테스트, Preview 테마와 탭 전환. 런처·실기기 애니메이션 N/T |
| Quick Calendar, 기존 사용자 데이터 | N/T | 경로와 저장 키 유지. 실제 데이터와 종단 간 동작 미검증 |
| GitHub Actions | N/T | days-full-qa.yml에 이 브랜치와 모의 발송 검사 추가. 원격 실행 결과 없음 |
| 실기기·운영·빌드 | N/T | 실제 Supabase, Google, CDN, APNs, Expo/FCM, Swift 컴파일, EAS, APK 및 실기기 검증 미수행 |

의존성 버전 변경은 없다. expo install --check 오프라인 통과, npm ci는 로컬에서 미실행. 앱 설정 버전은 Android 19와 iOS 18이다. 아래 각 ID의 첫 판정은 로컬 확인만 가리킨다. 실제 수신과 이미지는 별개다.

| TC | 로컬 | 실제 수신 | 실제 이미지 | 확인 내용 |
|---|---|---|---|---|
| FP-001, 002, 003 | P | N/T | N/T | 기본·히든 12종 원본 픽셀 대조, 선택별 URL과 미리보기 전환 |
| FP-004, 005 | P | N/T | N/T | 미선택·OFF 시 이미지 키 생략, OFF 모의 발송 |
| FP-006, 007, 008, 009, 010 | P | N/T | N/T | Google 종일·시간, 루틴 재검증, Task·D-Day 계산 |
| FP-011 | P | N/T | N/T | TOGETHER의 수신자 프로필 조회와 해제 시 발송 차단 |
| FP-012 | N/T | N/T | N/T | Android SDK 실패 경로 확인. 실제 이미지 오류·지연 미시험 |
| FP-013 | P | N/T | N/T | 조회 오류·시간 초과·잘못된 값, 403에도 ROUTINE 텍스트 발송 |
| FP-014 | P | N/T | N/T | 모의 포그라운드 처리기와 계정 검사 |
| FP-015, 016, 017 | N/T | N/T | N/T | 백그라운드·종료·잠금 화면 |
| FP-018, 019, 020 | P | N/T | N/T | 링크 데이터 보존, 중복 방지, 다른 계정 프로필 거부 및 기기 이전 |
| FP-021, 022 | P | N/T | N/T | 채널·소리·우선순위·TTL, History와 Receipt 모의 회귀 |
| FP-023, 024 | N/T | N/T | N/T | Android·iOS 실기기 미검증. 번들과 타깃 검사는 위 표 참조 |
| FP-025 | P | N/T | N/T | 미지원 ID와 설정 누락 시 텍스트만 생성. 미지원 OS 실물은 미시험 |
| FP-026 | P | N/T | N/T | 서울 06시 규칙을 입력해 ON/OFF 발송 시각 일치 확인. 저장소 기본 09시와 계정별 시각은 변경하지 않음 |

## 승인 후 적용 및 복구

1. 별도 검증 환경에서 백업과 스키마, check_pref 트리거, 활성 세션 RLS를 대조한다. 새 202701010001_friends_push.sql만 적용하고 표시 설정 변경 전후 changed, enabled와 기존 시각이 동일한지 확인한다.
2. 승인된 HTTPS 정적 호스트에 public/friends-push/v1만 동일 경로로 배포한다. 인증·리디렉션 없이 PNG 12개가 200과 image/png를 반환하는지 확인한다. 변경 시 버전 경로를 올린다. 운영 Storage 공개 전환은 필요 없다.
3. 기존 프로젝트에서 notifications 함수만 아래 명령으로 배포한다. 환경변수 FRIENDS_IMAGE_ORIGIN은 초기에는 비워 두고 사용자 설정과 기기 검증 준비 후 호스트까지만 지정한다. 예시는 https://static.example.org 이며 실제 주소로 교체해야 한다. Cron을 새로 등록하지 않는다.
4. 새 MY 설정을 포함한 Android preview APK와 별도 서명한 iOS 앱을 빌드한다. Android의 기존 FCM 자격 증명과 서명을 유지한다. iOS는 앱과 확장 프로필을 모두 확인한다. 실제 시험 기기에서 알림 수신·이미지·클릭을 나눠 기록한다. 표시 OFF, 계정 전환, 잘못된 이미지와 느린 네트워크도 시험한다.
5. 이상 시 FRIENDS_IMAGE_ORIGIN을 해제한다. 필요하면 이전 notifications 함수와 공유 모듈을 함께 재배포한다. 컬럼은 구버전과 호환되므로 이력·사용자 설정은 삭제하지 않는다. 확장 제거는 플러그인 등록을 되돌린 뒤 새 iOS 빌드가 필요하다.

```powershell
npx.cmd supabase functions deploy notifications --no-verify-jwt --project-ref PROJECT_REF
npx.cmd eas-cli build --platform android --profile preview
npx.cmd eas-cli build --platform ios --profile preview
```

기존 함수가 직접 Cron 비밀값과 진단 사용자 세션을 확인한다. 다른 함수에는 위 배포 옵션을 적용하지 않는다. 위 명령은 실행하지 않았다.
