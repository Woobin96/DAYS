# Google Calendar 설계와 운영 한계

[배포 절차](GOOGLE_CALENDAR_SETUP.md) · [검증 기록](QA_CHECKLIST.md)

## 기존 구조와 변경 지점

Phase 06의 Expo Router 탭·인증 복원·프로필 RLS·탈퇴 OTP·개인 일정 저장소를 유지한다. 개인 일정은 기존 events와 반복 규칙, 디데이와 할 일은 각각 기존 서비스가 관리한다. Google 권한은 로그인 세션에서 추측하지 않는다. Preview에서 서버 연결을 시작하지 않는다.

| 위치 | 역할 |
|---|---|
| src/features/google/Store.tsx, Panel.tsx | 현재 계정의 연결, 캘린더 선택, 자동·수동 갱신, 범위 캐시, MY 상태와 재시도 |
| src/services/google/client.ts, model.ts | OAuth 복귀 증명과 서버 통신, 페이지 조회, 발생일 변환, 출처 필터와 오류 문구 |
| src/features/auth/Session.tsx, src/services/auth/client.ts | 복귀 시 기존 세션 재확인, 로그아웃 정리, 동기화 요청 시간 제한 |
| src/features/calendar/{Store,Screen,Month,EventDialog}.tsx, src/types/domain.ts | 기존 날짜별 조회에 연결, 출처·색상·저장 대상·수정 범위·충돌 비교 |
| src/features/today/{Screen,Sections}.tsx, useTodayDashboard.ts | 오늘·진행 중·다가오는 일정이 Calendar와 같은 데이터 사용 |
| src/features/account/{Screen,Data,Removal}.tsx, src/services/account | 연결 관리, 내보내기 허용 필드, 약관·개인정보 고지, 탈퇴 안내 |
| supabase/functions/_shared/{gc-security,google}.ts | 암호화, 인증, 토큰, Google API 호출, 변경 조회와 제한된 일정 변환 |
| supabase/functions/google-calendar/index.ts | 인증 POST. start, finish, list, settings, sync, range, detail, insert, patch, delete, export, disconnect |
| supabase/functions/google-calendar-callback/index.ts | 공개 GET. 단발성 state를 검증한 뒤 앱에 임시 교환권 반환 |
| supabase/functions/delete-account/{index,flow}.ts | 재인증 후 연결 정리, 사진 삭제, Auth 삭제 |
| package.json, package-lock.json, licenses.json | 네트워크 복구 감지용 expo-network ~58.0.6 및 고지 |
| tests/google.test.mjs, tests/account.test.mjs | 동기화·날짜·필터·오류·탈퇴 중단 회귀 검사 |

## 계정과 인증

MY에서 [서버 기반 Authorization Code](https://developers.google.com/identity/protocols/oauth2/web-server)를 시작한다. 목록 읽기와 일정 읽기·쓰기만 요청한다. Google 로그인 이메일과 다른 계정도 직접 선택할 수 있다. 기본 캘린더 ID를 계정 표시·중복 제한에 사용한다. 이 식별자는 주소 변경에 영향을 받을 수 있다. DAYS 사용자별로 한 계정만 허용하고 한 기본 ID를 여러 DAYS 사용자에게 연결하지 않는다. 변경하려면 먼저 해제한다. 다중 계정 확장 시 사용자 단일 키·잠금·토큰 암호화 문맥도 connection_id 단위로 바꿔야 한다.

서버가 PKCE S256 검증 문자열, 임의 state와 만료 시각(10분)을 만든다. 허용한 주소로만 복귀한다. callback은 state 행을 한 번 소비하고 code와 verifier를 암호화한다. 앱은 3분짜리 교환권과 원래 앱의 난수(Web sessionStorage, 네이티브 보안 저장소)를 제시한다. 최초 사용자와 session_id까지 일치해야 한다. 그 뒤에만 서버에서 코드를 교환한다. 만료된 임시 행은 다음 시작 요청에서 청소한다. Google 거부 시 기존 로그인을 유지한다.

세션 검사는 Auth.getUser와 사용자 권한의 profiles 조회를 함께 사용한다. 관리자 권한 쿼리의 소유자는 인증 결과에서 얻는다. 비밀 값과 원문 오류를 반환하지 않는다. 운영 로그와 프록시에서도 인증 헤더·코드·쿼리·일정 본문 수집을 제한한다. 진단 시 사용자에게 노출되지 않는 오류 분류와 처리 시점만 사용한다. Google 토큰과 변경 커서는 별도 서버 키로 AES-256-GCM 암호화하며 사용자와 용도에 결합한다. 만료 90초 전 또는 401 수신 후 한 번 갱신한다. 같은 계정에서 새 refresh token이 생략되면 기존 값을 사용한다. 철회·만료 시 MY에서 재동의한다.

## 저장소와 접근

[추가 SQL](../supabase/migrations/202612160004_google_calendar.sql)의 모든 테이블에 RLS를 적용한다. anon 접근과 일반 클라이언트 쓰기를 허용하지 않는다.

| 테이블 | 내용 | 일반 사용자 조회 |
|---|---|---|
| google_calendar_connections | 계정, 자동 동기화, 기본 저장 대상, 연결 오류 | 활성 세션 본인 |
| google_calendars | 이름·색·권한·시간대·선택, 마지막 성공·오류·기간 | 활성 세션 본인 |
| google_calendar_events | 필요한 발생일 필드와 검색할 날짜 범위 | 활성 세션 본인 |
| google_calendar_event_links | DAYS 일정과 내보낸 Google 원본의 키 | 활성 세션 본인 |
| google_calendar_vault | 암호화된 접근·갱신 토큰 | 불가 |
| google_calendar_sync_state | 캘린더별 암호화된 변경 커서 | 불가 |
| google_calendar_oauth | 임시 승인 정보와 검증 해시 | 불가 |
| google_calendar_locks | 사용자별 120초 잠금 | 불가 |

## 동기화와 실패 복구

- 최초 연결은 [캘린더 목록](https://developers.google.com/workspace/calendar/api/v3/reference/calendarList/list)만 가져온다. 사용자가 켠 대상만 조회한다. 소유자·편집자만 저장 대상으로 지정한다. 선택을 끄면 캐시와 커서를 없애고 기본 저장 위치를 재검사한다. 다시 선택해도 내보내기 관계를 유지한다.
- 시작·로그인·Calendar 진입·앱 복귀·네트워크 복구 시 자동 설정을 확인한다. 앱에서 30초 내 자동 요청을 억제한다. 앱 요청을 순차 처리하고 서버는 days_gc_lock과 days_gc_commit에서 사용자별 잠금 소유권과 만료를 검사한다. 수동 요청, 직접 선택 및 쓰기 후 갱신은 별도다. 앱 종료 상태의 자동 동기화, Cron과 Webhook은 지원하지 않는다.
- 초기 변경 기준은 UTC 기준 과거 90일~미래 365일이다. 시차를 고려해 API 양끝에 이틀의 여유를 둔다. 약 한 달마다 범위를 다시 잡는다. 별도 날짜 탐색은 요청당 최대 93일로 제한하고 앱 메모리에만 보관한다. 자동을 끈 경우 범위 밖은 수동 동기화 직후에 조회한다.
- [증분 프로토콜](https://developers.google.com/workspace/calendar/api/guides/sync)과 [목록 파라미터 제약](https://developers.google.com/workspace/calendar/api/v3/reference/events/list)에 따라 변경 피드는 singleEvents=false, showDeleted=true로 고정한다. syncToken과 기간·정렬 필터를 혼용하지 않는다. 최종 페이지의 nextSyncToken만 후보로 쓴다. 변경이 없으면 발생일 조회를 건너뛴다. 변경·삭제가 하나라도 있거나 직접 쓰면 해당 캘린더의 제한된 기간만 singleEvents=true로 다시 조회한다. 반복 예외와 범위 밖으로 이동한 일정을 반영하기 위한 방식이며 변경이 잦은 큰 캘린더는 비용이 높다.
- 410은 해당 캘린더만 다시 구성한다. 페이지가 끊기거나 100페이지 제한·시간 제한을 넘으면 이전 성공본을 유지한다. 발생일과 커서는 한 트랜잭션에 반영한다. 다른 캘린더의 성공분은 유지한다. API 제한·일시 장애·네트워크 실패 시 읽기와 멱등 등록은 최대 두 번 지수 대기와 무작위 지연으로 재시도한다. [Google 오류 안내](https://developers.google.com/workspace/calendar/api/guides/errors)를 따른다.

## 원본과 편집

Google에서 만든 일정은 동기화 후 표시한다. Google 저장 위치에서 생성·수정·삭제하면 실제 API로 요청한 뒤 기존 기간을 새로 읽는다. 참석자 목록은 요청·저장하지 않는다. sendUpdates=none을 지정해도 참석자에게 알림이 갈 수 있어 UI에 고지한다. 읽기 전용·잠금·특수 유형은 편집을 막고 쓰기 직전에 역할을 다시 검사한다.

DAYS 일정은 사용자가 명시적으로 내보낼 때만 Google에 복사한다. 이후 양쪽은 독립적으로 편집한다. Google 사본이 조회되면 전체와 Today에서 연결된 로컬 원본을 숨긴다. DAYS 필터에는 원본이 남는다. 분할·예외가 있는 개인 반복 일정의 내보내기는 차단한다. 연결 해제는 원본을 삭제하지 않는다. 같은 일정의 중복 내보내기를 막기 위해 링크를 유지하므로 Google에서 사본을 삭제한 뒤 자동으로 다시 만들지 않는다.

[등록](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert)은 사용자·계정·캘린더·동작·요청 ID를 조합한 결정적 이벤트 ID를 사용한다. 같은 폼 재시도에서 409가 오면 실제 내용까지 확인한다. 새로 연 폼은 별도 요청이다. 제목과 날짜로 합치지 않는다. 수정 시 [ETag와 If-Match](https://developers.google.com/workspace/calendar/api/guides/version-resources)를 사용해 [바뀐 필드만 PATCH](https://developers.google.com/workspace/calendar/api/v3/reference/events/patch)한다. 충돌 시 최신본을 비교하고 유지 또는 다시 적용을 사용자가 선택한다. 사라진 원본은 다시 만들지 않는다. Google 쓰기와 DB는 분산 트랜잭션이 아니다. 응답 유실 또는 캐시 반영 실패 시 먼저 수동 동기화하고 원본과 연결 관계를 확인한다. 링크 저장 자체가 실패했다면 동일한 원본의 내보내기 재시도에서 ID와 내용을 재검사한다.

Google의 [반복 일정](https://developers.google.com/workspace/calendar/api/guides/recurringevents)은 발생 ID와 원래 시작값으로 구분한다. 이번 한 건과 전체 원본을 분리한다. 일·주·월·년·평일·주간 요일 조합, 종료 횟수와 날짜를 지원한다. 복잡한 기존 규칙은 보존하고 변경을 제한한다. 이번 및 이후 분할은 원본 단축과 새 시리즈 생성 사이에 예외 손실 위험이 있어 제외한다. 종일 종료일은 미포함이며 시각 일정은 오프셋과 시간대를 보존한다.

## 해제와 탈퇴

연결 해제 확인 후 Google에 권한 철회를 요청한다. 이미 무효한 토큰을 제외한 실패 시 중단한다. 성공 시 연결·토큰·선택·커서·캐시·링크·임시 행을 정리한다. 탈퇴는 본인 OTP와 세션을 다시 확인한 뒤 같은 정리를 하고 사진과 Auth 계정을 제거한다. 후속 단계 실패 시 일부 정리가 이미 끝났을 수 있으므로 재시도한다. 어느 경로에서도 Google 원본 일정 삭제를 호출하지 않는다. 개인정보 내보내기에는 계정 표시 정보와 캘린더, 캐시 일정의 지정 필드만 추가한다. 토큰과 임시 증명은 제외한다.

<a id="dday-sync"></a>
## D-Day 단방향 반영

기존 export는 events의 개인 일정만 지원한다. google_calendar_event_links는 events 외래 키에 묶여 있으며 원본 삭제 시 사라진다. D-Day에는 [별도 매핑 겸 재시도 테이블](../supabase/migrations/202612180001_dday_google.sql) 하나를 사용하고 events에 복제하지 않는다.

- D-Day 저장과 같은 트랜잭션에서 연결된 사용자만 google_dday_links에 대기를 기록한다. 대상은 첫 캘린더에 고정한다. 원본 삭제 시 외부 쓰기 가능성이 있으면 삭제 대기를 남긴다. 직접 권한은 본인 읽기뿐이다. 대표·고정·Calendar 표시만 바꾸는 빠른 동작은 새 전송을 시작하지 않는다.
- 기존 google-calendar의 dday 요청은 활성 세션·연결·사용자 잠금·선택 상태·실제 쓰기 역할을 검사한다. 서버가 원본과 매핑을 조회하고 사용자·Google 계정·대상·dday·원본 ID로 결정한 ID를 Google 호출 전에 저장한다. 응답 유실 시 같은 ID를 조회한다. 수정과 삭제는 ID, private 확장 속성, ETag로 보호한다. 이전 세대의 응답은 새 대기 건을 완료할 수 없다.
- 종일 일정은 기준일과 다음 날 사이의 날짜 범위다. 매년 2월 29일은 평년 정책에 따라 2월 마지막 날 또는 60번째 날을 사용한다. 새 사본의 Google 기본 알림은 끄고 기존 Google 알림 설정은 수정하지 않는다. 자동 100일, 메모와 사진은 전송하지 않는다. DAYS 화면에서는 매핑된 Google 사본을 제외하고 기존 디데이 표시 정책을 따른다.
- Google 응답과 캘린더 갱신을 확인한 뒤 대기를 해제한다. 전송 실패는 DAYS 저장을 되돌리지 않는다. Supabase 자체 저장에 실패하면 기존 저장 오류가 표시된다. 앱이 실행 중일 때 저장, 설정 변경 및 성공한 Google 동기화 후 대기를 처리한다. 앱 종료 중 서버만으로 재시도하지 않는다.
- Google에서 별도로 바꾼 내용은 D-Day로 역수입하지 않는다. Google에서 원본을 지워 같은 ID를 다시 사용할 수 없거나 소유 표시가 사라진 경우 자동으로 다른 ID를 생성하지 않는다. 연결 해제·탈퇴 시 매핑은 삭제하고 Google 일정은 남긴다. 다른 캘린더에 다시 내보내면 이전 대상에는 사본이 남을 수 있다.

### 삭제 확인과 재시도

1. 삭제 트리거는 Google 일정 ID를 확보한 매핑에 `pending=true`, `removing=true`와 새 `generation`을 기록한다. 전송 전 ID도 없는 매핑만 즉시 제거한다.
2. 앱은 삭제된 디데이 목록과 별개로 매핑을 다시 읽는다. 해당 ID의 삭제 건만 `action: "dday"`, `requestId`, 최신 `generation`, 고정된 연결과 캘린더로 요청한다.
3. 서버는 원본 부재와 매핑을 확인한다. 관리 표시가 있는 원본에만 ETag 조건으로 DELETE를 보낸다. 삭제 응답 또는 404·410 이후 같은 ID를 다시 조회한다. 강제 갱신 목록에도 원본이나 반복 회차가 없어야 같은 세대의 매핑을 제거한다.
4. 확인이 끝나지 않으면 D-Day 탭에서 **Google 동기화 다시 시도**를 누른다. 연결 만료 시 같은 계정으로 권한을 복구한다. 과거에 매핑을 잃은 사본을 제목이나 날짜로 찾아 지우지 않는다.
