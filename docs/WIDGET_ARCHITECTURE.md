# 홈 화면 위젯 설계

Expo 58.1.3의 bundledNativeModules와 [SDK 58 공식 문서](https://docs.expo.dev/versions/v58.0.0/sdk/widgets/)에서 expo-widgets ~58.0.33의 Android·iOS 지원을 확인했다. Expo Go에서는 사용할 수 없어 Development Build에서 검토한다. 현재 설치 및 기기 검증은 수행하지 않았다.

|종류|스냅샷 구성|
|---|---|
|D-Day Countdown, Anniversary Count Up, Multiple D-Day|현지 날짜별 계산 결과와 상세 대상|
|Today's Schedule, Upcoming Events|공개 가능한 일정 요약 및 시작 시각|
|Monthly Calendar, Weekly Calendar|날짜별 표시와 날짜 링크|
|Task Checklist|완료 상태 요약과 Task 링크|
|Quick Add|인증 후 등록 화면을 여는 목적지|

## 데이터와 갱신

1. 일정 생성·수정·삭제, 디데이 등록·수정·삭제, 할 일 완료 변경, Google 동기화 완료, 날짜·시간대·설정 변경, 로그인 시 WidgetService.refresh를 요청한다. 짧은 시간의 변경은 인스턴스별로 합친다.
2. 앱의 SnapshotBuilder가 공통 계산 규칙으로 현재 및 미래 날짜별 표시값을 만든다. 위젯에는 schema, 계정 세대 번호, 만료 시각, 시간대와 최소 표시 필드만 넘긴다. 제목은 기본 숨김이다. 이메일, 토큰, 원본 레코드와 세션 저장소 접근을 금지한다.
3. iOS App Groups 또는 Android 앱 전용 공유 파일에 임시 기록 후 원자적으로 교체한다. 세대가 달라진 쓰기를 버린다. 스키마 불일치와 만료 시 내용을 숨기고 앱 열기를 제공한다.
4. 로그아웃과 계정 전환 시 먼저 세대를 올리고 이전 예약과 작업을 취소한다. 공유 파일을 제거하고 빈 타임라인으로 교체한 뒤 OS 갱신을 요청한다. 이전 계정 링크는 거부한다.

## OS 제한

iOS는 WidgetKit에 현지 자정별 미래 타임라인을 제공하고 예산 안에서 갱신을 요청한다. Android는 AppWidget·Glance와 WorkManager를 후보로 두고 날짜·시간대 변경 시 재계산을 요청한다. 앱 종료 중에도 미리 생성한 날짜별 값을 활용한다. 절전, 강제 종료, OS 갱신 예산에 따라 표시가 늦어질 수 있으며 자정이나 실시간 갱신을 보장할 수 없다. 다음 앱 활성화 때 누락을 보정한다.
