# DAYS 0.2.7 · 화면 비교와 QA

2027-01-01 · feature/days-full-redesign · [디자인 시스템](../DESIGN_SYSTEM.md) · [변경 파일](files.md)

기준은 원격의 0.2.6 시그니처 인트로 및 빌드 기록에 frontend-skill 설치가 더해진 1982ff1이다. 변경 전 미커밋 파일은 없었다. 0.2.7은 Android versionCode 18, iOS buildNumber 17이다. 기존 식별자와 EAS 서명 설정은 유지했다.

## 화면과 동작

| 화면 | 바뀐 내용 |
|---|---|
| Home | DAY SPLIT, 날짜와 남은 할 일, 주 이동, 다음 일정, 시간표와 실천 목록, 디데이와 향후 일정. 우측 상단에서 빠른 추가를 연다. 오늘 요약과 선택일 목록은 분리한다. |
| Calendar | 연월을 제목으로 사용하고 보기와 출처를 구분한다. 오늘은 외곽선, 선택일은 면으로 표시한다. 검색은 선택한 기간에 이미 접근 가능한 일정의 제목·장소·메모만 사용한다. 일정 상세의 날짜, 시각, 장소, 메모, 알림을 분리했다. |
| D-Day | 전체 보기에서 주요 디데이를 한 번만 크게 노출한다. 고정·대표는 별도 표시한다. 검색·필터와 순서 편집에는 해당 원본을 포함한다. 사진과 색 설정은 유지한다. |
| To-Do · ROUTINE | 탭과 추가 동작을 한 줄에 모으고 진행률 아래에 필터, 목록과 완료 상태를 배치한다. 루틴은 기존 기간별 기록에서 해당 주의 요일별 진행을 계산한다. |
| TOGETHER | MY DAYS와 OUR DAYS를 구분하고 함께한 일수, 일정, 공동 루틴, 기념일, 공유 할 일, 버킷리스트, 사진 기록을 그룹화한다. 연결된 계정에서만 표시한다. |
| FRIENDS | 기본 9종과 히든 3종을 분리하고 미리보기, 보유·잠금 표시, 출석 및 선택 UI를 개선했다. |
| MY · 알림함 | 프로필, 친구, 화면·알림·진단, 캘린더, 연동, 개인정보, 도움말, 앱 정보를 그룹화했다. Android에는 홈 위젯 경로를 안내한다. 알림함은 날짜별 목록을 사용한다. |
| 로그인 · 편집 | 로그인과 인증 폼, 모달과 선택기, 빠른 추가, 저장 피드백을 정돈했다. 가입·복구, Google 연동, 알림 상세, 내보내기, 탈퇴 및 문서 화면은 기존 절차에 공통 UI를 적용했다. |

**범위와 미적용 사항**  로컬·원격 브랜치와 커밋, 작업 트리에서 Quick Calendar 자연어 처리 구현을 찾지 못했다. 기존 빠른 추가 → 일정 편집과 날짜·시간 선택, 저장·오류 경로를 유지했다. 자연어 분석, 최근 입력, 템플릿, 추천 및 충돌 판정은 새로 만들지 않았다. 위젯 런처 원본과 인트로 애니메이션은 보존했다. DB·RLS·서버 함수·OAuth·푸시 정책·데이터 형식은 변경하지 않았다.

## QA

P는 명시한 환경에서 통과, F는 실패, N/A는 적용 대상 없음, N/T는 미실행이다. 웹의 픽셀 폭은 실기기 판정과 분리했다.

| 검증 | 판정 | 결과와 한계 |
|---|---|---|
| TypeScript strict · npm run typecheck | P | 오류 0건 |
| npm test | P | 141개 통과, 실패·건너뜀 0개. 인증·일정·디데이·할 일·루틴·공유·친구·알림·위젯·인트로·선택기와 내비게이션 기존 테스트 및 두 신규 테스트. Node 모듈 형식 경고가 있다. |
| 핵심 색상 대비와 레이아웃 | P | 기본 글자·상태색·선택 조합 4.5대 1 및 폭·배율·Safe Area에 따른 분기 테스트. 사용자 색·사진과 모든 조합을 인증하지 않는다. |
| Expo Web 개발 Preview | P | Chrome에서 로그인 진입, 다섯 탭과 루틴의 로그인 필요 상태, FRIENDS, 빠른 추가 시트, 연월 선택·취소, 빈 선택일과 오늘 복귀를 확인했다. |
| 로컬 연동 동작 | P | 임시 일정 생성 → 시작일·시각 선택기 확인 → 저장 → 검색 → 상세 수정 → 삭제 → 빈 검색 결과. 할 일 검색, 완료 및 실행 취소, 디데이 검색·보기 메뉴, 모모 선택 후 Home 표시를 확인했다. |
| Android · iOS Metro | P | Expo export --platform android --platform ios --no-bytecode. JS 각각 3,516,400 / 3,518,305바이트. 두 번들에서 Preview 시작 문구와 표본 일정 제목이 검출되지 않았다. 실제 배포 앱의 접근 차단은 별도 확인이 필요하다. |
| Quick Calendar 전용 흐름 | N/A | 기준 브랜치에서 구현을 찾지 못했다. |
| 실계정 및 운영 연동 | N/T | 실제 가입·복구, Google OAuth·동기화, 서버 CRUD, 루틴 완료와 공동 수행, TOGETHER 권한·사진, 출석·잠금 해제, 정기 푸시·알림 수신은 실환경으로 검증하지 않았다. |
| 실기기·배포 | N/T | Android·iOS, Fold·태블릿, 회전 중 상태, 키보드·화면 읽기·큰 글자, 실제 모션, 테마 재기동, 런처 위젯·딥 링크, 앱 업데이트와 데이터 보존, 네트워크 장애·로딩은 추가 검증이 필요하다. |
| EAS Cloud preview APK | N/T | 승인 전이므로 실행하지 않았다. 로컬 Gradle 및 네이티브 도구 설치도 수행하지 않았다. |

### 검토 중 수정한 사항

- 좁은 화면에서 떠 있는 추가 버튼이 날짜와 메뉴를 가려 상단에 고정했다. 주·월 7열의 좁은 날짜 셀과 밀집 일정 막대는 48dp 정사각형을 보장할 수 없다. 상세 목록과 날짜 이동 경로를 병행한다.
- FRIENDS 반응형 격자의 히든 중복과 빈 문자열 렌더링 경고를 해결하고 선택과 복귀를 재확인했다. 설정과 캐릭터 기록에는 개발용 계정을 추가하지 않았다.

## 실제 렌더링

Expo Web 개발 모드, 운영 환경 변수 없이 메모리 예시만 사용했다. 390 × 844 기준으로 비교한다. 플랫폼별 시스템 바와 폰트 세부 표현은 다를 수 있다.

### Home

| 0.2.6 | 0.2.7 Light | 0.2.7 Dark |
|---|---|---|
| ![Home before](screens/before-home.png) | ![Home light](screens/light-home.png) | ![Home dark](screens/dark-home.png) |

### Calendar

| 0.2.6 | 0.2.7 Light | 0.2.7 Dark |
|---|---|---|
| ![Calendar before](screens/before-calendar.png) | ![Calendar light](screens/light-calendar.png) | ![Calendar dark](screens/dark-calendar.png) |

### D-Day

| 0.2.6 | 0.2.7 Light | 0.2.7 Dark |
|---|---|---|
| ![D-Day before](screens/before-dday.png) | ![D-Day light](screens/light-dday.png) | ![D-Day dark](screens/dark-dday.png) |

### To-Do

| 0.2.6 | 0.2.7 Light | 0.2.7 Dark |
|---|---|---|
| ![To-Do before](screens/before-task.png) | ![To-Do light](screens/light-task.png) | ![To-Do dark](screens/dark-task.png) |

### ROUTINE

| 0.2.6 | 0.2.7 Light | 0.2.7 Dark |
|---|---|---|
| ![ROUTINE before](screens/before-routine.png) | ![ROUTINE light](screens/light-routine.png) | ![ROUTINE dark](screens/dark-routine.png) |

### MY

| 0.2.6 | 0.2.7 Light | 0.2.7 Dark |
|---|---|---|
| ![MY before](screens/before-my.png) | ![MY light](screens/light-my.png) | ![MY dark](screens/dark-my.png) |

### 로그인

| 0.2.6 | 0.2.7 Light | 0.2.7 Dark |
|---|---|---|
| ![로그인 before](screens/before-login.png) | ![로그인 light](screens/light-login.png) | ![로그인 dark](screens/dark-login.png) |

### 입력 및 캐릭터

| 빠른 추가 | 연월 | FRIENDS |
|---|---|---|
| ![빠른 추가](screens/light-sheet.png) | ![연월](screens/light-picker.png) | ![기본과 히든](screens/light-collection.png) |
| ![다크 빠른 추가](screens/dark-sheet.png) | ![다크 연월](screens/dark-picker.png) | ![다크 캐릭터](screens/dark-collection.png) |

| 날짜 | 시각 | 일정 상세 |
|---|---|---|
| ![날짜](screens/date.png) | ![시각](screens/time.png) | ![일정 상세](screens/detail.png) |

| 검색 | 완료와 취소 | 친구 선택 |
|---|---|---|
| ![검색](screens/search.png) | ![할 일](screens/check.png) | ![친구 선택](screens/selected.png) |

| 다음 주 빈 일정 | 오늘 복귀 | 320 × 740 |
|---|---|---|
| ![빈 시간표](screens/empty.png) | ![오늘과 캐릭터](screens/back.png) | ![커버 폭](screens/cover-home.png) |

### 좁은 화면과 넓은 화면

[280 × 653 축약 헤더](screens/narrow-calendar.png) · [844 × 390 가로 선택기](screens/landscape-picker.png)

[720 × 880 단일 열](screens/fold-home.png) · [1024 × 768 MY](screens/wide-my.png)

![1024 × 768 Home](screens/wide-home.png)
