# DAYS · A Better Everyday

## 구성 원칙

따뜻한 종이 위에 또렷한 먹색 숫자와 DAY SPLIT의 주황 점을 놓듯, 여백과 정렬로 하루의 순서를 드러낸다.

- 정보 순서는 오늘 날짜와 바로 다음 일정, 선택한 날의 시간표, 할 일과 루틴, 기념일과 이후 일정 순이다. 추가 동작은 오른쪽 상단에 고정한다. 넓은 홈은 시간표와 실천 목록을 나란히 둔다.
- 움직임은 탭 위치 이동, 선택·완료 표시, 입력 화면의 진입과 복귀에 집중한다. 시스템 동작 줄이기를 따른다.
- frontend-skill의 앱 원칙에 따라 섹션은 선과 여백으로 나누고 사진과 FRIENDS 원본을 보존한다. 대표 디데이와 같이 면 자체가 상호작용인 곳에만 넓은 배경을 쓴다.
- 변경 전 0.2.6에서는 홈의 큰 대표 카드가 일정을 밀고, 달력은 보기와 출처에 두 줄의 채운 버튼을 사용했다. To-Do는 진행 카드와 두 목록 필터가, MY는 중첩된 구획과 영문 분류가 첫 화면을 차지했다. 탭은 하단에 떠 있었다.

## 토큰과 구성

[src/theme/tokens.ts](../src/theme/tokens.ts)가 기준이다. DAY SPLIT과 인트로 원본 색은 별도로 보존한다.

| 용도 | Light | Dark |
|---|---|---|
| background | #FCFBF8 | #17181C |
| surface / elevated | #FFFFFF / #FFFFFF | #212227 / #2B2C32 |
| secondary / paper | #F0EEE9 / #FFF5EB | #292A30 / #302720 |
| text / textSecondary / muted | #17181C / #494846 / #676461 | #FAF7F2 / #D4D1CB / #B2AFAE |
| border / disabled | #E4E1DA / #C4C1BA | #393A40 / #5F6067 |
| accent / primary / selected | #FF9355 / #A44212 / #FFE5D1 | #FF9355 / #FF9355 / #482F22 |
| success / warning / error | #24633B / #805200 / #AE3038 | #9ED8AA / #EAC47A / #FF9590 |

- 주황 면에는 Midnight 잉크를 쓰고 라이트의 작은 주황 글자는 진하게 보정한다. 기본 버튼은 전경색, 보조 행동은 중립색, 파괴적 확인은 오류색을 사용한다. 캘린더 원본 색과 디데이 사진·지정색은 데이터와 연결된다.
- Pretendard와 시스템 폴백을 사용한다. 제목은 32·28·22·18, 본문은 16·15, 보조 텍스트는 13이다. 시간과 수치에는 고정폭 숫자를 사용한다. 날짜와 탭처럼 열 수가 고정된 곳은 배율 상한 또는 자동 맞춤을 사용한다.
- 간격은 4·8·12·16·20·24·32·40·48dp를 기준으로 한다. Safe Area를 뺀 폭이 360 미만이면 좌우 16, 600 미만이면 20, 그 이상이면 32를 쓴다. 가용 폭이 800 × max(1, 글자 배율) 이상이면 Columns에서 두 열로 전환한다.
- [공통 UI](../src/components/index.tsx)의 AppScreen·AppHeader·AppButton·AppIconButton·AppCard·AppChip·AppTextInput·Segments·EmptyState·AppSkeleton·Toast·BottomSheet를 활용한다. 설정 행은 account/Parts의 Group과 Item, 고정 추가는 AddAction, 공통 모달과 전환은 Motion에 있다.
- PickerField에서 DaysDatePicker와 DaysTimePicker를 호출한다. 선택 범위, 선택 확정, 선택 취소와 삭제를 분리한다. FloatingTabs는 [플로팅 캡슐](./gnb/LIQUID.md)을 표시한다. 기존 경로, 리스너와 키보드·하단 여백 계산을 재사용한다.
- 선택과 완료는 약 160ms, 등장 전환은 210ms다. 탭 인디케이터는 약 210ms 동안 늘어났다가 원형으로 돌아온다. 탭 화면과 모달은 Router·플랫폼의 전환 시간을 사용하며 동작 줄이기 설정을 반영한다. 인트로와 픽셀 캐릭터의 기존 재생 설정을 유지한다.

[실제 비교 이미지와 한계](redesign/README.md)
