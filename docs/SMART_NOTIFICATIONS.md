# DAYS 0.3.0 · 자동 알림과 FRIENDS

기준은 Release UX Polish af71f4e다. [0.2.8 구현](calendar-friends/README.md)과 [서버 등록 및 운영](NOTIFICATION_SETUP.md)을 이어 사용한다.

## 운영 조사와 변경 영향

- 2027-01-02 KST 반영 전 조회에서 운영 notifications v8은 2026-12-31 09시 42분 배포본이었다. Cron days-notifications는 1개 활성 상태였다. v8의 발송 코드는 원본 제목을 그대로 사용했고 friendArtwork, richContent, 유형별 이모지 생성이 모두 없었다. DB에도 show_friend가 없었다. 0.2.8의 beadf866은 서버와 DB가 별도로 배포되어야 동작한다. 수신된 텍스트만으로 FCM·APNs나 OS가 이모지를 제거했다고 볼 근거는 없다.
- 기존 개인 D-Day 2건의 개별 규칙에 명시적 OFF, 공통 시간과의 차이, 별도 지정일과 사전 알림은 각 0건이었다. 과거 데이터와 기존 MY 시각은 일괄 수정하지 않는다. 기존 09시 저장값도 유지한다. 신규 설정의 공통 시간 기본값은 06시이며 이 값을 따르는 신규 종일 일정과 날짜형 할 일 등에도 적용된다. quiet가 22~07시면 06시 알림은 건너뛴다.
- D-Day 저장은 원본 한 건으로 끝난다. 별도 규칙이 없으면 days_notice_sources가 [0]을 제공하며 기존 빈 offsets와 지정일 없음은 OFF다. 과거 개별 시각·사전 알림·지정일·알림 전용 annual은 새 계산에 쓰지 않는다. 삭제와 수정은 Cron에서 최신 원본을 재조회한다. 개별 OFF를 일괄 ON으로 바꾸지 않는다. 기존 OFF를 새 편집 화면에서 개별 해제할 수 없다.
- 일반은 당일 한 번, 생일은 매년만, 연애·결혼기념일·기념일과 기존 누적형 중 연례와 자동 기념일이 모두 켜진 항목은 매 100일과 매년이다. 선택한 카테고리가 생일이면 항상 생일 규칙이 우선이다. 시작일 포함은 N−1일, 경과는 N일이다. 평년 윤일 대체는 개인 설정에 따라 2월 28일 또는 3월 1일이다. 화면의 7·30·50·150일과 임의 지정 숫자는 자동 푸시 대상에 추가하지 않는다. 공통 반복 OFF는 최초 기준일 이후 반복을 막는다.
- TOGETHER는 만난 날과 직접 등록한 공유 기념일을 각각 독립 원본으로 읽는다. 시작일 포함, 평년 2월 28일로 계산한다. 공유 알림·연결·전체·종류·반복 설정과 시간대는 수신자별로 평가한다. 같은 원본의 같은 날짜에 주년이 100일 배수와 겹치면 주년 하나만 보낸다. 개인과 다른 공유 원본은 제목·날짜가 같아도 합치지 않는다.
- Google 사본은 연결 ID와 반복 원본 ID로 제외한다. 날짜별 occurrence_key와 기존 이력·기기별 작업 고유 키, 경로 재검사, 모호한 네트워크 실패 재발송 금지를 유지한다. 기존 10분 Cron 허용 구간 안에서도 이미 지난 현지 날짜는 제외한다. 알림 권한과 서버 등록이 필요하다. 기기 예약 모드에 서버 발송을 겹치지 않는다.

## 이미지와 메시지

- 수신자의 선택은 profiles.character_id와 character_enabled에 동기화된다. 서버 전용 days_notice_friend가 기존 보유·유효한 전체 이용 권한을 다시 확인한다. 상대방의 선택은 쓰지 않는다. show_friend, 캐릭터 활성화, 선택 ID, 공개 URL 중 하나라도 유효하지 않으면 텍스트만 보낸다. 이미지 실패로 다시 보내지 않는다.
- 기존 투명 128×128 PNG 12개를 재사용한다. [고정 커밋 공개 경로 예시](https://raw.githubusercontent.com/Woobin96/DAYS/beadf866e0d35da1bb963d55488d438d3ca9484c/public/friends-push/v1/momo.png)와 같은 방식으로 인증·리디렉션 없이 12개 모두 HTTP 200, image/png, 로컬 파일과 바이트 일치를 확인했다. 환경변수 FRIENDS_IMAGE_ORIGIN이 있으면 기존 HTTPS 호스트가 우선한다. 빈 문자열이면 이미지가 비활성화된다. 단말에서의 다운로드는 별도 확인이 필요하다. 공개 호스트 가용성은 외부 서비스에 의존한다.
- [Expo Push API](https://docs.expo.dev/push-notifications/sending-notifications/)에 JSON UTF-8로 richContent.image와 mutableContent를 보낸다. 서버는 Expo REST를 직접 호출한다. 앱의 expo-notifications 58.1.12에서 RemoteNotificationContent가 FCM imageUrl을 내려받고 ExpoNotificationBuilder가 setLargeIcon을 사용한다. 실패 시 비트맵을 생략한다. 연결과 읽기 제한은 각각 8초다. 기존 Small Icon·채널·소리·진동·높은 우선순위·TTL 300초를 유지하며 제조사별 축소 표시와 확장 사진 크기를 보장하지 않는다.
- 기존 동일 SDK Android 설치본은 서버 변경으로 이미지와 이모지를 처리할 수 있다. 개별 설정 제거와 새 진단에는 0.3.0 APK가 필요하다. iOS는 기존 DaysFriendsService가 Expo body._richContent.image를 받아 번들 PNG를 첨부한다. 새 고정 경로 인식에는 0.3.0 확장을 서명한 iOS 앱이 필요하다. 확장 오류·만료 시 원문을 반환한다. 앱 아이콘은 유지되며 상세 이미지는 확장했을 때만 보일 수 있다.
- 일정은 실제 분류명과 ID, Google은 캘린더 이름을 사용한다. 미분류는 📅, 여행 ✈️, 병원 🏥, 청약 🏠, 업무 💼, D-Day ⏳, 기념일 🎉, 생일 🎂, 공유 기념일 💛, 할 일 📝, 루틴 🔔이다. 원래 제목이 이미 이모지를 포함하면 추가하지 않는다. 숨김 상태면 제목과 본문을 일반 DAYS 문구로 제한한다.
- 세션 전용 Developer Mode에서 다음 7일 내 조회 가능한 첫 알림과 현재 기기용 6종 테스트를 지원한다. 루틴과 Google은 서버가 제공하는 발생 범위에 한정된다. 표시하는 Payload는 실제 시험용이며 토큰·계정·검사 ID를 가린다. 서버 PNG 검사는 단말의 표시 증거가 아니다. 시험은 인증된 현재 세션의 토큰 지문과 등록이 일치해야 하며 1분에 한 번이다. Ticket, Receipt, 앱 수신, 알림창, 실제 이미지를 각각 확인한다.

## 검증과 QA

2027-01-02 로컬 검사에서 npm run typecheck, npm test 175/175, Deno 2.9.10 check, 모의 Expo 발송, PGlite 0.6.4의 notification-v2·together·attendance·secret-friends, Android와 iOS Hermes 번들이 통과했다. 실제 Supabase와 외부 제공자를 대체한 시험 결과는 아래 근거에만 사용했다. 의존성 변경은 없다. Xcode 확장 타깃 생성 시험은 Swift 서명·실기기 시험과 구별한다.

P는 해당 범위 통과, F는 실패, N/T는 미실행, N/A는 적용 대상 없음이다. 실제 수신·렌더링을 요구하는 항목은 단말 증거가 없으면 N/T다. 43건 중 아래 P는 소스·로컬 SQL·모의 발송 기준이다.

| ID | 판정 | 확인 범위 또는 남은 검증 |
|---|---|---|
| DD-001 | P | 새 원본만 저장하고 기본 [0] 조회 |
| DD-002 | P | 등록·편집 공용 Dialog에서 알림 편집 제거, Toast 확인 |
| DD-003 | N/T | 목표일 한 번 계산 통과, 실제 당일 수신 필요 |
| DD-004 | P | 기존 ON 원본 자동 계산, 빈 규칙 제외 |
| DD-005 | P | 생일 반복만 계산 |
| DD-006 | P | 시작일 포함 100일과 모의 Cron 전송 |
| DD-007 | P | 200일 및 1,100일 계산 |
| DD-008 | P | 1주년 계산 |
| DD-009 | P | 2주년 계산 |
| DD-010 | N/T | 두 계정별 공유 조회·차단은 통과, 양측 실수신 필요 |
| DD-011 | P | SQL 기준일 수정, 다음 조회 반영 |
| DD-012 | P | 삭제 후 원본 제외, 전송 직전 재검사 |
| DD-013 | P | 과거 기준일, 변경 시각, 자정 경계 |
| DD-014 | P | MY 시각·서울·뉴욕·DST |
| DD-015 | P | 연도 전환·윤년·평년 두 정책 |
| DD-016 | P | 전체 및 D-Day·반복 OFF, 방해 금지 |
| PUSH-001 | N/T | 텍스트 실수신 |
| PUSH-002 | N/T | Emoji 단말 표시 |
| PUSH-003 | N/T | 한글과 Emoji, UTF-8 왕복만 통과 |
| PUSH-004 | N/T | 선택한 이미지 실제 표시 |
| PUSH-005 | N/T | Emoji와 이미지 통합 표시 |
| PUSH-006 | N/T | 선택 변경 후 다음 수신 화면 |
| PUSH-007 | N/T | 기본 캐릭터 단말 표시 |
| PUSH-008 | N/T | 히든 캐릭터 단말 표시 |
| PUSH-009 | N/T | 조회 실패·404 모의 단건 통과, 단말 실패 시험 필요 |
| PUSH-010 | N/T | 포그라운드 |
| PUSH-011 | N/T | 백그라운드 |
| PUSH-012 | N/T | 프로세스 종료 |
| PUSH-013 | N/T | 잠금 화면과 미리보기 제한 |
| PUSH-014 | N/T | 알림센터 |
| PUSH-015 | N/T | 축소 상태 |
| PUSH-016 | N/T | 확장 상태 |
| PUSH-017 | N/T | Android 실기기 |
| PUSH-018 | N/T | iOS 실기기 |
| PUSH-019 | N/T | TOGETHER 수신자별 이미지 실물 확인 |
| PUSH-020 | P | 규칙 충돌, Cron 재실행, 이력 키, Google 연결 사본과 독립 일정, 기기 모드 |
| PUSH-021 | N/T | 채널 매핑과 음소거 모의 통과, 실기기 소리와 진동 확인 필요 |
| PUSH-022 | N/T | 이력 URL 유지, 실제 탭 이동 확인 필요 |
| PUSH-023 | P | 모의 이력 생성과 오류 차단, SQL 고유 키 |
| PUSH-024 | P | 전체 OFF 계획·기기 등록과 수신 처리 차단 |
| PUSH-025 | N/T | Google 일정 조회·계산·중복 제외 로컬 통과, 실수신 필요 |
| PUSH-026 | N/T | ROUTINE SQL·모의 발송 통과, 실수신 필요 |
| PUSH-027 | N/T | To-Do 완료·반복 계산 통과, 실수신 필요 |

P 17, F 0, N/T 26, N/A 0. DDAY-001~045 등 기존 전체 수동 회귀와 Google 실계정 쓰기, 실제 푸시 화면은 미검증이다. ADB 연결 목록에 단말이 없었다. 수신 화면을 모의 이미지로 대체하지 않았다.

## 반영 및 복구

승인된 배포 순서는 202701010001_friends_push.sql, 20270102020834_smart_notifications.sql, notifications와 공유 모듈, 두 플랫폼 preview다. 이미 적용한 파일은 재실행하지 않는다. Cron과 Firebase 인증은 그대로 둔다. 장애 시 이미지 호스트를 빈 값으로 설정할 수 있다. 전체 복구에는 이전 notifications v8과 기존 days_together_sources 및 days_notice_sources 정의, 신규 기본 시각 09시 복원이 필요하다. 사용자 설정·작업·이력은 삭제하지 않는다.

## 운영 반영 결과 · 2027-01-02 KST

[구현 커밋과 변경 파일 29개](https://github.com/Woobin96/DAYS/commit/d96c299f8ccea6caa820641c0c07ba056947af2d) 기준이다. 별도 승인 후 두 마이그레이션을 순차 적용했다. 원격 이력은 friends_push 20270102022715, smart_notifications 20270102022716으로 기록됐다. 저장소 파일명과 적용 시각이 다르므로 재적용하지 않는다. 기존 09시 설정 수는 그대로였고 두 계정 모두 권한 검사 후 선택 캐릭터가 조회됐다. 새 조회 RPC의 실행 권한은 service_role만 허용하고 anon과 authenticated는 거부함을 확인했다. 배포 전후 Supabase 경고 등급 이상 이슈 집계는 동일했다.

- 11시 27분 37초 notifications v9 ACTIVE. 운영 소스를 다시 받아 커밋의 함수·설정 9개와 대조했다. 기존 Cron 1개와 함수 내부 인증, Firebase 설정을 유지했다. 11시 28분부터 11시 41분까지 v9 호출 14회가 모두 HTTP 200, errors 0이었다. 이 구간 신규 실발송 작업은 0건이다. 사용자 계정으로 시험 발송을 대신 실행하지 않았다.
- [Android EAS preview](https://expo.dev/accounts/qwesadasd/projects/days/builds/582b4166-f72c-489e-a87a-b3f19f35c734) 완료. com.woobin96.days 0.3.0 (22), minSdk 24, targetSdk 36, APK 106,815,646바이트, SHA-256 `8d02f3d5a6791e001c929b9425cd8033b39d46531d4069dab6bb5c7fa414b252`. APK v2 서명, 16KB 정렬, POST_NOTIFICATIONS, 기본 알림 아이콘 메타데이터와 FCM 서비스, 번들 포함을 확인했다. 이 PC의 0.2.10 (21) APK와 서명 인증서 및 Firebase 리소스 5개가 일치했다. 실제 설치 기기의 서명은 미확인이다.
- iOS preview는 EAS 계정에서 Apple 팀과 내부 배포용 서명 자격 증명을 찾지 못해 제출 전에 중단됐다. Apple Developer 팀, 시험 기기 등록, 배포 인증서와 DAYS·DaysFriendsService 각각의 프로비저닝이 필요하다. 암호화 수출 규정 관련 대화형 질문은 임의로 답하지 않았다. iOS 네이티브 빌드와 APNs 수신은 N/T다.
- 실기기 확인 시 HOME 좌측 DAYS 로고를 1.5초 이내 간격으로 10회 눌러 진단을 연다. 허용된 본인 시험 기기에서 6종을 1분 간격으로 보내고 번호와 수신 화면을 대조한다. 두 계정 기념일, 해제, 잠금, 축소·확장, 앱 종료, 링크 이동과 실제 음향·진동도 각각 확인한다. 계정과 본문을 가린 증거만 남긴다.
