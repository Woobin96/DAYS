# 캘린더 데이터 경계

- public.calendars와 event_categories는 사용자별 원본과 분류다. events는 사용자와 캘린더를 동시에 참조한다. days_private.days_active_user() 및 RLS가 본인 접근을 제한한다.
- src/services/calendar/repository.ts는 days_event_page로 구간을 조회하고 days_write_event로 revision을 확인하며 저장한다. 종일 종료일은 제외한다. 개발 Preview에서는 별도 메모리 저장소를 사용한다.
- 디데이는 [별도 원본](DDAY_DATA_MODEL.md)을 사용한다. events에 삽입하거나 일정의 revision, 동기화 상태, 외래 키를 변경하지 않는다. show_in_calendar를 끄면 날짜별 조회에서 제외된다. 대표 여부에는 영향이 없다.
