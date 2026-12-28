# 디자인 시스템

src/theme/tokens.ts가 색과 글꼴 규격의 기준이다. 화면은 useTheme와 AppText를 사용한다.

|토큰|Dark|Light|
|---|---|---|
|background|#121418|#F7F7F5|
|surface|#24272D|#FFFFFF|
|secondary|#1B1E24|#EEEEEC|
|primary|#FF9355|#C45520|
|text|#F7F7F5|#121418|
|muted|#A0A4AE|#646872|
|border|#343842|#E3E3E3|
|disabled|#555962|#CFD0D3|
|blue|#89B4FA|#245DA6|
|success|#9ED8AA|#24633B|
|warning|#EAC47A|#875500|
|error|#E57373|#B33131|

Pretendard Display 32 Bold, H1 28 Bold, H2 22 SemiBold, H3 18 SemiBold, Body Large 16 Medium, Body 14 Regular, Caption 12 Regular를 사용한다. OS 배율을 따르고 일곱 열의 날짜는 폭에 따라 배율을 제한한다.

간격은 4·8·12·16·24·32·48, 모서리는 8·12·16·20, 터치 영역은 최소 48dp 기준이다. 콘텐츠 최대 폭은 620이며 세로 스크롤을 제공한다. 선택 탭은 primary, 나머지는 muted를 적용한다.

AppScreen, AppHeader, AppText, AppButton, AppIconButton, AppCard, AppTextInput, AppDivider, AppChip, AppSwitch, AppCheckbox, AppSkeleton, EmptyState, ErrorState, LoadingIndicator, SectionHeader를 제공한다. BottomSheet, ConfirmDialog, Toast는 Props 계약만 있다. 공식 브랜드는 [DAY SPLIT](day-split/README.md)이다. 원본은 assets/brand/days-logo.svg, 앱 안의 공통 심볼은 BrandMark에서 관리한다.
