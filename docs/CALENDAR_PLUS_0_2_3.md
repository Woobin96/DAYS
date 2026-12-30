# DAYS 0.2.3 Calendar Plus 검증 기록

기준은 fix/notification-review-022의 bfbdddfc8f725f086385e6414590ecb4a76ef743이다. GitHub 비교에서 main보다 10커밋, feature/days-push-diagnostics보다 6커밋 앞서며 두 비교의 behind는 0이다. 로컬 Windows 실행 환경이 setup refresh had errors로 시작하지 못해 Git 상태와 로컬 미커밋 파일은 확인하지 못했다. GitHub에서 기준 SHA를 지정해 feature/days-calendar-plus를 만들었다.

## 변경과 동작

- 기존 Calendar 탭, 선택일, 필터, 상세 화면, 등록 및 편집 기능을 사용한다. 월간은 주별로 보이는 구간의 같은 행을 확보하고 다음 주에도 가능한 한 행을 유지한다. +N은 일간 보기로 전환한다.
- 주간과 일간의 선택일 목록 아래에 가로 스크롤 시간표를 둔다. 종일과 시간 지정을 분리한다. 경과 시간으로 서머타임을 처리하고 아주 짧은 일정도 최소 48분 높이를 확보하므로 막대의 시각적 길이와 실제 길이는 다를 수 있다. 실제 시간은 목록과 상세를 참고한다.
- 목록은 한 달씩 교체 조회한다. 다일 일정은 해당하는 각 날짜에 한 번씩 나온다. 동일한 날짜의 중복은 발생 ID로만 판별한다.
- 표시 설정은 기기의 계정별 저장소를 사용한다. 기본값은 기존 마지막 보기 복원, 일요일 시작, 인접 월 표시, 기본 간격과 원래 일정 색상이다. 캘린더 시간대는 알림 설정의 선호 시간대를 사용하고 유효하지 않으면 기존 기본 시간대를 쓴다.
- 로컬 일정 조회는 범위별 캐시와 90ms 지연을 사용한다. 20초 제한은 화면의 대기를 종료한다. 전송 중인 SDK 요청 자체는 취소하지 않는다. 권한과 인증 오류에서는 해당 화면의 결과를 비운다. 커플 일정은 현재 연결 정보에서 다시 계산한다.

## 검증 근거

| 결과 | 환경과 범위 |
| --- | --- |
| PASS | V8에서 타입을 제거한 날짜·배치 함수와 저장소의 날짜 유틸리티, eventDays를 사용했다. 내장 Temporal과 Intl로 신규 테스트 6개 본문을 실행했다. Node의 프로젝트 테스트 실행은 별도다. |
| PASS | 2000~2039년 960개 월/시작 요일 조합의 시작 요일, 주 단위 길이 및 당월 일수를 대조했다. 100건씩 300회 생성한 다일/시간 일정의 행과 열 충돌 및 숨김 수를 검사했다. |
| PASS | 화면의 조회 effect 본문을 V8에서 분리해 타이머와 range를 모의 처리했다. 연속 이동 50회, 늦은 응답, 500, 시간 초과, 42501, 재시도, 401을 확인했다. |
| FAIL | Windows 샌드박스 초기화. 명령 프로세스를 만들지 못했다. |
| NOT TESTED | npm run typecheck, npm test, 실제 React Native 렌더링, 네트워크와 로그인, 계정 전환, 커플 해제, Google 오류·반복 예외, 일정 CRUD, 설정 복원, 백그라운드 복귀, 전체 회귀 및 성능 전후 측정 |
| NOT TESTED | Android 일반·Fold 커버·Fold 메인·Tablet, iOS, Web, 큰 글꼴·화면 회전·라이트/다크, 실제 서명 및 업데이트 설치, 모든 빌드와 번들 |
| N/A | package.json에 ESLint와 별도 통합 테스트 스크립트가 없다. DB·RLS·Edge Function·Firebase 변경이 없다. |

## 재현 및 빌드

기존 로컬 변경을 보호하려면 별도 디렉터리에서 다음 순서로 확인한다. Node 24, npm 11 및 기존 프로젝트의 환경변수가 필요하다.

```powershell
git clone --single-branch --branch feature/days-calendar-plus https://github.com/Woobin96/DAYS.git DAYS-023
Set-Location DAYS-023
npm ci
npm run typecheck
npm test
npx expo export --platform android --output-dir dist/android
npx expo export --platform ios --output-dir dist/ios
npx expo export --platform web --output-dir dist/web
```

EAS에서 기존 서명과 배포 이력을 먼저 대조한다. 저장소의 Android 13을 14로 올렸다. iOS에 명시된 이전 번호가 없어 14로 지정했다. 원격의 최신 번호가 14 이상이면 빌드 전에 더 큰 값으로 조정한다. 기존 preview와 새 store 프로필의 환경변수 및 기존 서명 키를 확인한다. 새 키를 생성하지 않는다. 아래 명령은 원격 빌드이며 이번 작업에서는 실행하지 않았다.

```powershell
npx eas-cli build --platform android --profile preview
npx eas-cli build --platform android --profile store
npx eas-cli build --platform ios --profile store
```

성공한 순서대로 0.2.3_days.apk, 0.2.3_days.aab, 0.2.3_days.ipa로 다운로드한다. Android는 apksigner verify --print-certs로 기존 APK와 인증서 SHA-256을 대조하고 테스트 기기에서 adb install -r 0.2.3_days.apk 후 일정과 설정을 검증한다. 서명이 다르면 설치를 중단하고 기존 앱을 삭제하지 않는다.

## 출시 전 확인

Google 부분 실패 시 원격 캐시 표시와 권한 철회, 지연된 계정 변경, 반복 예외, 화면 이탈과 복귀를 실제 환경에서 검증한다. 월간 좁은 셀의 터치 영역, 다수 동시 일정의 가로 스크롤, 설정과 필터 복원도 확인한다. HOME, D-Day, Task, ROUTINE, MY, TOGETHER, FRIENDS, SPLIT, 위젯, 푸시, 서버 진단과 인증 회귀가 남아 있다. 실제 빌드와 회귀 전에는 출시 승인으로 간주하지 않는다.
