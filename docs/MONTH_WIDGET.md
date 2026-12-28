# DAYS 월간 위젯 개편

|라이트|다크|
|---|---|
|![라이트 모드 월간 예시](../plugins/days-widget/res/drawable-nodpi/days_widget_preview_month.png)|![다크 모드 월간 예시](../plugins/days-widget/res/drawable-night-nodpi/days_widget_preview_month.png)|

위 그림은 Android 테스트에서 실제 MonthPainter에 가상 일정과 MOMO를 넣어 만든 380×400dp 예시다. 런처 캡처가 아니다. 위젯 선택기는 previewImage와 previewLayout을 제공받고, 시스템 야간 모드에 따라 리소스를 선택할 수 있다. 실제 위젯은 앱 테마 설정을 따른다.

## 무엇이 바뀌었나

기존 월간 위젯은 한 날짜의 색상점과 별도의 하단 일정 목록으로 구성됐다. 일정을 보려면 날짜를 선택해야 했고, 각 셀이 독립적이어서 다일 일정을 하나의 구간으로 표시하기 어려웠다. 이번에는 하단 목록의 높이를 주별 행에 돌려주고 날짜 배경, 일정 바, 터치 영역을 나눴다.

- 앱 Calendar 월·주 보기와 월간 위젯은 일요일부터 시작한다. MY의 주 시작 메뉴를 없앴고 과거 설정값은 무시한다. Today 탭 주간 스트립은 기존 정책을 유지한다.
- 월 제목의 눈 아이콘을 누르면 해당 위젯의 일정과 캐릭터가 숨겨진다. 이전·다음은 한 달씩, 오늘은 현재 월로 이동한다. 표시 월은 위젯마다 현재 월 기준 상대값으로 저장한다.
- + 버튼은 이번 달이면 오늘, 다른 달이면 그달 1일로 일정 작성 화면을 연다. 기존 편집창이 열려 있으면 덮어쓰지 않는다. 날짜, 바, +N은 모두 누른 날짜의 전체 필터로 연결한다. 하나의 비트맵에서 여러 날짜에 걸친 바를 개별 터치 대상으로 삼으면 겹친 영역이 모호해져 날짜별 터치를 채택했다.
- 앱 로그인 경로와 위젯 세대 검사를 재사용한다. 일정 생성은 앱에서 저장을 눌러야 이뤄진다. 홈 화면에는 일정 제목이 노출될 수 있으므로 공용 기기에서는 숨김을 사용한다.

## 날짜와 일정 배치

1. WidgetHost가 CalendarProvider의 이전 달부터 다음 달까지의 범위를 재사용한다. 반복 발생일과 수정·삭제 예외는 기존 일정 저장소에서 처리한다. 연결된 Google 사본은 캘린더와 원본 또는 반복 시리즈 ID로 제외한다. D-Day는 MY 표시와 항목의 달력 표시가 모두 켜져야 한다. Google 공휴일 캘린더의 종일 일정으로 식별된 날짜만 공휴일로 강조한다. 별도의 법정 공휴일 DB는 없다.
2. 종일 일정은 날짜 문자열을 보존하고 종료일 전날까지 표시한다. 시간 일정은 시작과 종료 직전 1ms를 기존 앱 캘린더 시간대로 계산한다. 동일 제목이어도 원본 ID·출처·발생일이 다르면 유지한다. 유효하지 않은 범위와 취소 항목은 제외한다.
3. 앱은 Temporal, Android는 UTC GregorianCalendar로 날짜만 계산한다. 일요일부터 토요일까지 4~6주를 채우며 인접 월 날짜도 포함한다. 종일·다일 우선, 시작, 종료, 제목, 식별자 순으로 정렬한다.
4. 각 주에 걸친 범위를 7비트로 표현한다. 겹치는 일정은 서로 다른 줄에 배치하고 비어 있는 줄은 재사용한다. 가능한 경우 전 주와 같은 줄을 선택한다. 주 경계에서는 바를 나누고 계속되는 끝을 표시한다. 같은 주의 월 경계는 양쪽 배경을 나누되 제목은 한 번만 그린다.
5. 높이상 보이지 않는 일정은 위쪽 줄이 비는 구간만 다시 배치한다. 날짜의 전체 일정 수에서 실제 노출 수를 뺀 만큼 +N을 표시한다. 원본 일정색과 테마를 섞어 배경·글자·띠를 그리며 색이 없거나 잘못되면 브랜드색을 쓴다.

## Android 렌더링과 갱신

- 기본 4×4, 최소 276×272dp다. 런처의 크기 후보 또는 방향별 너비·높이와 글자 배율, 주 수를 반영한다. 너비 330dp 미만 또는 높이 320dp 미만은 간격을 줄이고, 390×420dp 이상은 글자와 여백을 키운다. 날짜와 일정 글자의 최소 논리 크기는 10dp다. 헤더 버튼은 48dp, 날짜는 7등분이므로 좁은 화면에서 48dp 미만일 수 있다.
- Canvas에 한 장을 그리고 RemoteViews의 투명한 주별 7칸과 헤더에 접근성 설명과 변경 불가 PendingIntent를 배치한다. 이미지 크기는 기기 배율을 따르되 화면 픽셀 수와 125만 픽셀 중 작은 값으로 제한한다. ARGB 원본 기준 약 5MB 이하다. 큰 화면에서는 선명도가 떨어질 수 있고 실제 런처의 전송 한계와 클릭 정렬은 별도 확인이 필요하다.
- 기존 DAYS FRIENDS 설정과 상태 판정으로 선택한 한 프레임만 쓴다. 너비 319dp 미만, 비활성화, 숨김, 로그아웃에서는 자리를 남기지 않는다. 앱의 명시적 라이트·다크 설정이 시스템보다 우선한다.
- 앱 데이터 갱신은 200ms 동안 묶고 같은 정상 스냅샷의 재저장을 건너뛴다. 위젯 변경, 날짜·시간대·환경 변경, 재부팅 및 앱 교체 시 기존 캐시에서 다시 그린다. 서버 조회나 애니메이션용 작업을 런처에 추가하지 않았다. OS가 방송이나 주기 갱신을 지연하면 자정과 시스템 테마 전환 반영도 늦어질 수 있다.
- 캐시는 앱 전용 noBackupFilesDir에 둔다. 조회 실패 시 마지막 정상 값을 유지하고 상태를 안내한다. Google의 부분 실패는 기존 저장소가 반환한 범위만 보일 수 있다. 캐시가 없거나 범위 밖인 달에도 날짜는 표시한다. 앱을 다시 열면 저장 범위를 갱신한다. 계정 변경·로그아웃은 데이터와 친구 설정 및 이전 링크 세대를 비우고 기기 테마만 유지한다.

## 검증 기록

|대상|결과|
|---|---|
|TypeScript, npm test|통과. 79건. 일요일 격자, 윤년, 종일 종료, DST, 이모지, 출처 중복, 기존 서비스 회귀, 플러그인 재실행 포함|
|정적 검사|변경 TS·JS 15개에 임시 ESLint와 Prettier 검사 통과. 저장소에 전용 lint 스크립트는 없음|
|Expo|SDK 58 prebuild 설정 확인. Android·iOS·Web 번들 내보내기 통과|
|Android|별도 검증 폴더에 Config Plugin으로 원본을 복사하고 리소스 연결, Kotlin 컴파일, Robolectric API 35 테스트 11건 통과. 기존 Date·D-Day·Today·Task·Overview, 월간 배치와 터치, 캐시, 계정 분리, 테마, 친구 9종 포함|
|실환경|**NOT TESTED**. APK·EAS 빌드, 서명 일치와 업데이트 설치, One UI, 실서버 동기화, 실제 로그인 만료·재부팅, iOS·Web 기기 실행|

Android 프로젝트를 준비한 검증용 체크아웃의 android 디렉터리에서 아래 명령으로 재검사한다. 샘플 PNG는 app/build/month-light.png와 month-dark.png에 생성된다.

```powershell
.\gradlew.bat :app:testDebugUnitTest --init-script ../tests/widget-native/check.gradle --tests "com.woobin96.days.widget.*"
```

## 다음 배포 확인

기존 0.1.5 배포본의 패키지는 com.woobin96.days, versionCode는 6, 서명 인증서 SHA-256은 `06527fc953659a0c236849d0cac77b6244c130724f1b229d6c58caca6b8257e0`이었다. 소스 versionCode를 7로 올렸다. eas.json의 cli.appVersionSource는 명시되지 않았다. 배포본과 실제 설치본이나 EAS 서명이 같다고 가정하지 않는다. EAS 프로젝트, 소유자, 키, 서버 설정은 변경하지 않았다.

1. 다음 빌드 승인 시 기존 배포 경로와 키를 사용한다. 설치 전에 설치본과 새 APK 각각에 대해 aapt2 dump badging 및 apksigner verify --print-certs로 패키지명, 버전 코드와 인증서를 비교한다. 새 코드가 설치본보다 높고 동일 서명인지 확인한다. 불일치하면 설치를 멈추고 기존 키와 버전 설정을 확인한다. 앱을 삭제하지 않는다.
2. One UI에서 선택기 샘플과 라이트·다크·시스템 전환, 캐릭터 교체·숨김, 최소·기본·확장 크기와 큰 글자를 확인한다. 2026년 2월·12월·8월로 4·5·6주를 비교한다.
3. 시험 캘린더에서 겹치는 다일 일정, 월말과 자정 종료, 반복 예외, Google 수정·삭제와 D-Day 사본을 앱과 대조한다. 위젯 두 개에서 월 이동, 오늘, 추가, 마지막 주, +N, 연속 터치와 삭제·재등록을 확인한다.
4. 앱 종료, 오프라인, 재시작, 재부팅, 시간대 변경, 세션 만료, 로그아웃과 계정 전환 후 접근성 설명을 포함해 이전 일정이 노출되지 않는지 확인한다. 나머지 위젯 5종도 재확인한다.

## 변경 파일 36개

- [README.md](../README.md)
- [app.config.ts](../app.config.ts)
- [docs/CALENDAR_SPEC.md](../docs/CALENDAR_SPEC.md)
- [docs/DAYS_FRIENDS.md](../docs/DAYS_FRIENDS.md)
- [docs/MONTH_WIDGET.md](../docs/MONTH_WIDGET.md)
- [docs/MY_PRIVACY.md](../docs/MY_PRIVACY.md)
- [docs/WIDGET_INTEGRATION.md](../docs/WIDGET_INTEGRATION.md)
- [docs/WIDGET_UI_QA.md](../docs/WIDGET_UI_QA.md)
- [plugins/days-widget/Dashboard.kt](../plugins/days-widget/Dashboard.kt)
- [plugins/days-widget/Month.kt](../plugins/days-widget/Month.kt)
- [plugins/days-widget/MonthRenderer.kt](../plugins/days-widget/MonthRenderer.kt)
- [plugins/days-widget/res/drawable-night-nodpi/days_widget_preview_month.png](../plugins/days-widget/res/drawable-night-nodpi/days_widget_preview_month.png)
- [plugins/days-widget/res/drawable-nodpi/days_widget_preview_month.png](../plugins/days-widget/res/drawable-nodpi/days_widget_preview_month.png)
- `plugins/days-widget/res/drawable/days_widget_selection.xml` 삭제
- [plugins/days-widget/res/layout/days_widget_calendar_panel.xml](../plugins/days-widget/res/layout/days_widget_calendar_panel.xml)
- [plugins/days-widget/res/layout/days_widget_preview_month.xml](../plugins/days-widget/res/layout/days_widget_preview_month.xml)
- [plugins/days-widget/res/layout/days_widget_week.xml](../plugins/days-widget/res/layout/days_widget_week.xml)
- [plugins/days-widget/res/values-night/days_widget_colors.xml](../plugins/days-widget/res/values-night/days_widget_colors.xml)
- [plugins/days-widget/res/values/days_widget_colors.xml](../plugins/days-widget/res/values/days_widget_colors.xml)
- [plugins/days-widget/res/xml/days_widget_month.xml](../plugins/days-widget/res/xml/days_widget_month.xml)
- [plugins/days-widget/withDaysWidget.js](../plugins/days-widget/withDaysWidget.js)
- [src/features/account/Data.tsx](../src/features/account/Data.tsx)
- [src/features/account/Screen.tsx](../src/features/account/Screen.tsx)
- [src/features/calendar/Month.tsx](../src/features/calendar/Month.tsx)
- [src/features/calendar/Screen.tsx](../src/features/calendar/Screen.tsx)
- [src/features/widgets/Host.tsx](../src/features/widgets/Host.tsx)
- [src/features/widgets/calendar.ts](../src/features/widgets/calendar.ts)
- [src/features/widgets/schema.ts](../src/features/widgets/schema.ts)
- [src/services/account/settings.ts](../src/services/account/settings.ts)
- [src/services/calendar/dates.ts](../src/services/calendar/dates.ts)
- [src/types/domain.ts](../src/types/domain.ts)
- [tests/account.test.mjs](../tests/account.test.mjs)
- [tests/month-widget.test.mjs](../tests/month-widget.test.mjs)
- [tests/widget-foundation.test.mjs](../tests/widget-foundation.test.mjs)
- [tests/widget-native/java/DashboardTest.java](../tests/widget-native/java/DashboardTest.java)
- [tests/widget-native/java/MonthTest.java](../tests/widget-native/java/MonthTest.java)
