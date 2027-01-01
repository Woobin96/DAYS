# DAYS 플로팅 캡슐 복원

[기존 구현 4c96dfc](https://github.com/Woobin96/DAYS/blob/4c96dfc/src/navigation/FloatingTabs.tsx)과 [당시 사양](../FLOATING_GNB.md)을 기준으로 캡슐과 아이콘·라벨 배치를 복원했다. 직전 리뉴얼 [bc22e38](https://github.com/Woobin96/DAYS/commit/bc22e38)의 다섯 탭과 본문은 유지했다. 당시 캡슐은 한 칸 너비의 선택 배경이 210ms 동안 이동했다. 이번에는 정지할 때 원형이 되고 이동 중에 가로로 늘어난다.

## 전후 비교

Expo 웹 개발 Preview에서 390 × 844로 렌더링했다. 이전 화면은 리뉴얼 커밋의 캡처다. 네이티브 실기기 캡처나 로그인된 계정의 화면이 아니다.

| 화면 | 복원 전 | 복원 후 |
| --- | --- | --- |
| 홈 · 라이트 | ![이전 홈](../redesign/screens/light-home.png) | ![플로팅 홈](light-home.png) |
| 달력 · 라이트 | ![이전 달력](../redesign/screens/light-calendar.png) | ![플로팅 달력](light-calendar.png) |
| 홈 · 다크 | ![이전 홈 다크](../redesign/screens/dark-home.png) | ![플로팅 홈 다크](dark-home.png) |
| 달력 · 다크 | ![이전 달력 다크](../redesign/screens/dark-calendar.png) | ![플로팅 달력 다크](dark-calendar.png) |

## 이동과 방향 전환

![라이트 탭 전환](liquid-light.gif)

![다크 탭 전환](liquid-dark.gif)

Chrome에서 렌더링한 GNB를 16ms 간격으로 캡처했다. 탭에 도착한 뒤 잠시 멈추며 MY에서 홈으로 이동하는 도중 64ms 시점에 D-Day를 누른다. GIF는 동작 예시이며 기기 프레임 속도 측정 자료로 사용하지 않는다.

- 좌우 여백 20dp, 너비 최대 480dp, 기본 높이 64dp, 반경 32dp, 하단 시스템 여백 + 12dp다. 가용 폭이 294dp 미만이면 48dp 터치 영역을 우선해 좌우 여백을 줄인다. 글자 확대 시 높이는 최대 72dp다.
- iOS와 웹은 expo-blur를 사용한다. Android는 반투명 배경을 사용한다. 라이트 모드 작은 라벨에는 기존의 진한 글자색을 유지했다.
- 선택의 기준은 Router의 state.index다. 서로 다른 속도의 Reanimated 스프링 두 개가 하나의 인디케이터 중심과 가로·세로 배율을 제어한다. 탭 단위로 계산해 폭이 바뀌면 새 위치에 맞춘다. 시스템 동작 줄이기를 따른다.
- 기존 탭 이벤트, 길게 누르기, 링크 생성, 햅틱, 화면 전환, 키보드 표시 감지와 콘텐츠 하단 여백 계산을 재사용한다.

## 검증 기록

P는 해당 환경에서 통과, F는 실패, N/T는 미실행, N/A는 이번 범위에 해당하지 않음을 뜻한다.

| 환경 | 항목 | 결과 |
| --- | --- | --- |
| 로컬 | npm ci, 라이선스 고지 갱신, TypeScript 검사, npm test 143개 | P |
| 로컬 | Expo SDK 패키지 버전 검사 | F |
| Metro | Android 및 iOS JavaScript 번들 내보내기 | P |
| 단위 테스트 | 하단 여백 0·16·34·48dp, 좌우 안전 영역, 글자 배율, 5개 터치 영역, 정지 원형·늘어남·반대 방향·경계 | P |
| Chrome Preview | 다섯 탭 경로와 선택 상태 및 인디케이터 중심 일치, 양방향 이동, 연속 선택, 동작 줄이기 | P |
| Chrome Preview | 라이트·다크, 320·344·390·768·844·1194px 너비 변경과 가로 화면, 검색 입력 포커스 시 숨김과 해제 시 복귀 | P |
| Chrome Preview | 390 × 844에서 다섯 탭의 마지막 텍스트 하단이 최대 744px로 캡슐 상단 768px보다 위에 표시됨 | P |
| 로컬 | 기존 네이티브 경로 처리 함수에 다섯 탭의 days 스킴을 전달해 최초 진입·실행 중 경로 보존 확인 | P |
| Android·iOS 실기기 | 시스템 딥 링크 진입, 네이티브 키보드, 제스처·3버튼, 회전·Fold 전환, 블러·대비, 실제 프레임 속도 | N/T |
| EAS | 승인 전 APK 빌드 | N/T |
| 서버·데이터 | 데이터 변경 및 마이그레이션 | N/A |

웹에서 이동 시작부터 원형 복원까지 약 210ms로 관찰했다. 탭이 바뀌는 도중 재선택해도 같은 인디케이터가 마지막 위치로 이동했다. 캡처 시 Expo Fast Refresh 표시만 제외했다.

expo-blur 58.0.7은 SDK 58 권장 범위에 맞는다. expo install --check는 기존 expo, expo-linking, expo-router, expo-sharing, expo-splash-screen의 패치 버전 차이를 보고했다. 이번 변경에서는 해당 패키지 버전을 유지했다.
