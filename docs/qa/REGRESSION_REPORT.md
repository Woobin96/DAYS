# 회귀 검증 기록

0.2.3의 3d32d04를 0.2.4의 07535cf 및 dadb68e와 비교했다. 각 결함의 3회 재현 표본에서 모두 같은 결과가 나왔다. 수정 후 같은 입력으로 3회씩 실행해 실패가 없었다. 확인 범위는 아래 함수와 모의 의존성이다.

| 결함 | 관련 TC | 수정 전 F | 수정 후 P | 수정 커밋 |
| --- | --- | --- | --- | --- |
| DAYS-QA-0001 | TC_PUSH_006 | 취소 1회, 등록 1회 | 취소 0회, 등록 0회 (3/3) | 07535cf |
| DAYS-QA-0002 | TC_GOOGLE_004 | 성공한 빈 배열 | network 거절 전달 (3/3) | 07535cf |
| DAYS-QA-0003 | TC_TODO_004 | RangeError 전파 | 시간대 설정 확인 문구 반환 (3/3) | 07535cf |
| DAYS-QA-0004 | TC_CALENDAR_007 | 3월 1~2일로 계산 | null로 제외 (3/3) | 07535cf |
| DAYS-QA-0005 | TC_ROUTINE_003 | 완료량 0 | 완료량 1 유지 (3/3) | 07535cf |
| DAYS-QA-0006 | TC_MY_002 | 0.2.2와 0.2.3 불일치 | 0.2.4 일치, 중복 없음 (3/3) | 07535cf |
| DAYS-QA-0007 | TC_CALENDAR_008 | kr 0개 | days, kr 각 1개 (3/3) | dadb68e |
| DAYS-QA-0008 | TC_CALENDAR_009 | 삭제 ID 1개 | 삭제 ID 0개 (3/3) | dadb68e |

## 원인과 영향

- **DAYS-QA-0001** 사용자 ID만 비교해 같은 ID의 새 세션을 구분하지 못함. 새 세션의 로컬 알림 및 기기 경로에 영향을 준다. 조치 내용은 등록 시작 세대를 저장하고 채널·토큰·취소·RPC 경계에서 재확인. 근거는 tests/push-diagnosis.test.mjs · same-user login.
- **DAYS-QA-0002** 실패 시 초기 결과 배열로 계속 진행. 외부 범위 캐시와 마지막 정상 화면에 영향을 준다. 조치 내용은 최초 캐시 읽기 실패와 접근 거부는 오류를 전달하고 실패 항목 제거. 근거는 tests/full-qa.test.mjs · Google reads.
- **DAYS-QA-0003** Temporal의 잘못된 시간대 예외 미처리. 시간 지정 할 일 저장 전 검증에 영향을 준다. 조치 내용은 RangeError를 한국어 안내로 변환하고 나머지 예외 재전파. 근거는 tests/full-qa.test.mjs · task validation.
- **DAYS-QA-0004** Date.parse가 초과 일자를 자동 보정. Calendar, HOME, 위젯 날짜 투영에 영향을 준다. 조치 내용은 시작·종료의 날짜 부분을 validDay로 검증. 근거는 tests/full-qa.test.mjs · invalid civil.
- **DAYS-QA-0005** 배열 마지막 레코드를 무조건 사용. 루틴 요약 및 위젯 투영에 영향을 준다. 조치 내용은 날짜와 본인·상대별로 revision 비교. 근거는 tests/full-qa.test.mjs · routine replays.
- **DAYS-QA-0006** Calendar Plus 변경 내역 누락. MY 업데이트 목록 및 기존 picker 테스트에 영향을 준다. 조치 내용은 0.2.3 및 0.2.4 내역 추가. 근거는 tests/picker.test.mjs · MY 업데이트 조건.
- **DAYS-QA-0007** 날짜 인덱스와 막대가 id만 키로 사용. 월간·주간·일간·목록에 영향을 준다. 조치 내용은 원본·ID·최초 발생일 복합 키를 배치와 렌더링에 공통 적용. 근거는 tests/full-qa.test.mjs · cross-source.
- **DAYS-QA-0008** 취소 상태만 검사하고 삭제 시각 미검사. 날짜별 목록 및 막대 수에 영향을 준다. 조치 내용은 인덱싱 전 삭제 표시 제외. 근거는 tests/full-qa.test.mjs · deleted rows.

## 실행 근거와 재발 방지

- tests/full-qa.test.mjs에 잘못된 시작·종료일, 시간대 및 DST, 루틴의 양쪽 revision, Google 실패·재시도, 삭제 표시 및 다른 원본 ID를 넣었다. 범위 함수 테스트에서는 저장소의 TypeScript 파서로 useMemo 팩토리를 추출해 SDK 없이 실행하도록 했다. 이 Node 테스트 파일 자체는 아직 N/T다.
- tests/push-diagnosis.test.mjs에는 모의 Expo 토큰 발급 중 로그아웃과 동일 계정 재로그인을 넣었다. 기존 tests/picker.test.mjs의 버전 조건은 유지했다.
- V8에서 실제 함수 본문과 모의 의존성으로 재현했다. 토큰 대기 중 세션 세대를 바꿨을 때 이전 등록의 취소 호출과 RPC 호출이 각각 1에서 0으로 줄었다. 기존 푸시 진단 8개와 신규 동일 계정 테스트 1개 본문은 수정 후 모두 P다. 정상 세션에서 다시 등록하는 조건도 확인했다.
- Google 최초 읽기 실패 후 같은 구간을 두 번 요청했다. 첫 요청은 network로 거절됐고 재시도 두 호출은 하나의 Promise를 공유해 새 행을 반환했다. 전체 캐시 읽기는 2번이었다.
- 후속 비교 중 월간 위젯과 Calendar Plus의 원본 식별·삭제 처리 차이를 추가 발견했다. 동일 ID를 가진 days, kr과 days 재전송 및 삭제 행을 혼합했다. 이전 days, days에서 수정 후 days, kr로 바뀌었고 숨겨질 삭제 행은 1개에서 0개가 됐다. 실제 서버가 동일 ID를 발급했다는 의미는 아니다.
- 다일 일정 100건에 500자 제목을 넣어 31일 × 100회 색인 및 행 배치를 반복했다. 표시 한도 4건에서 모든 날짜의 +96을 확인했다. 속도·메모리는 측정하지 않았다.
- V8 재실행에서 기존 notifications 13개, routine 5개, calendar-plus 6개, auth 4개, today 8개, dday 8개, task 7개, together 4개와 account·friends·secret-friends·month-widget·google의 선별 본문을 확인했다. 한 TC가 여러 본문을 묶으므로 CSV의 수치와 본문 수는 다르다. 네이티브 런처·실제 토큰·OS는 포함되지 않는다.
- 화면 조회 effect는 가상 타이머로 연속 정리 50회, 이전 응답 지연, HTTP 500, 20초 제한, 접근 거부, 재시도, 401을 대조했다. 실제 네트워크 종료, 앱 수명주기와 React 마운트는 검증하지 못했다.

## 재실행

Node 24와 프로젝트 테스트 환경에서 아래 순서로 수행한다. 기존 검증의 삭제·조건 변경 없이 전체 결과를 따로 보관한다.

```powershell
npm ci
npm run typecheck
node --test tests/full-qa.test.mjs tests/push-diagnosis.test.mjs tests/calendar-plus.test.mjs tests/picker.test.mjs
npm test
npx expo export --platform android --output-dir dist/android
npx expo export --platform ios --output-dir dist/ios
npx expo export --platform web --output-dir dist/web
```

Verified는 표에 기재한 재현 계층에 한정한다. 실기기·서버·기존 설치본 회귀는 MANUAL_QA_CHECKLIST.md에 남겨 두었다. 실제 환경에서 재현되면 같은 결함을 Reopened로 변경한다.

## 잔여 QA 재검증 · 0.2.4

평가 범위는 9bff1e4의 미수행 항목이다. 앱 코드는 동일하며 3869498에 두 모의 검증을 추가했다. 소스에서 타입과 모듈 구문을 제거한 뒤 V8에서 테스트 본문을 실행했다. 프로젝트 전체 Node 테스트와 원격 서버는 실행하지 않았다.

| TC | 입력과 관찰 결과 | 판정 |
| --- | --- | --- |
| TC_GOOGLE_011 | 합성 원본 A와 B의 동기화를 함께 요청했다. B의 두 번째 페이지에서 limit(429), upstream(503), network를 각각 한 번씩 주입했다. 세 경우 모두 A는 최종 커서와 정상 행을 받았다. B는 해당 오류를 반환하고 기존 커서를 변경하지 않았다. 복구 후 B의 최종 커서와 결과 행이 A와 일치했다. | P · 서비스 Mock |
| TC_PUSH_013 | 테스트 발송 후 DeviceNotRegistered, 만료된 결과, 채널 불일치, 자격 증명 오류를 차례로 주입했다. 폐기 경로는 준비 해제, 만료 결과는 저장소에서 제거했다. 채널 불일치 시 추가 전송이 없었고 자격 증명 실패 시 티켓이 없었다. 갱신된 모의 토큰으로 복구한 뒤 접수와 실수신 미확인 문구를 구별했다. | P · SDK Mock |
| TC_CALENDAR_010 | previewRepository 두 개로 등록, 제목과 색상 수정, 오래된 revision 삭제 거부(P0002), 올바른 revision 삭제를 확인했다. 다른 저장소는 비어 있었다. | N/T · 실제 앱과 서버 제외 |
| TC_TOGETHER_007 | refresh의 첫 조회보다 연결 해제 응답을 먼저 완료했다. 이전 응답과 화면 종료 후 응답은 반영되지 않았고 OUR 모드 종료, 저장 키 삭제, 위젯 비우기 요청이 각각 관찰됐다. | N/T · 권한·사진·OS 미확인 |
| TC_ROUTINE_006 및 TC_PUSH_014 | 모의 dispatch에서 발송 직전 원본이 사라진 루틴은 routine_changed, 공유 활동은 pair_changed로 차단했다. 유효 루틴은 중복 요청 두 번에 한 번만 모의 발송했다. | N/T · 실제 기기와 원인별 취소 미확인 |

추가로 notifications/index.ts의 result에 모의 저장소를 연결했다. 기기 폐기, 공급자 자격 증명 오류, 응답 누락 3건은 모두 failed였고 실패 진단은 3회, 기기 비활성화 요청은 1회였다. 이후 정상 티켓과 영수증은 ticket → accepted로 구분했다. 실제 Cron 집계나 기기 도착은 확인하지 않았다. 공통 모의 객체에 영향을 받는 push-diagnosis의 기존 9개 본문과 신규 1개 본문은 모두 통과했다.

### 재실행 명령

```powershell
npm run typecheck
npm test
node --test --test-name-pattern="TC_GOOGLE_011|TC_PUSH_013" tests/google.test.mjs tests/push-diagnosis.test.mjs
```

로컬 실행기가 시작되지 않아 이 명령들의 실제 종료 코드는 없다. 서명 및 설치 승인 전까지 설치 명령을 실행하지 않는다.
