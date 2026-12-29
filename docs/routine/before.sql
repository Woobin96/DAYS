-- Read only. Every prerequisite must be true and every new object must be absent.
select to_regprocedure('days_private.days_active_user()') is not null as session_ok,
 to_regprocedure('days_private.current_pair()') is not null as pair_ok,
 to_regprocedure('days_private.ping(uuid)') is not null as signal_ok,
 to_regclass('public.together_signal') is not null as realtime_ok,
 to_regprocedure('public.days_together_sources(uuid)') is not null as shared_notice_ok,
 (select count(*)=5 from information_schema.columns where table_schema='public' and table_name='notification_preferences'
 and column_name in ('enabled','task','repeating','default_clock','timed_minutes')) as preferences_ok;
select obj from (values
 (to_regclass('days_private.routines')::text),
 (to_regclass('days_private.routine_periods')::text),
 (to_regclass('days_private.routine_logs')::text),
 (to_regprocedure('public.days_routine(text,jsonb)')::text),
 (to_regprocedure('public.days_routine_sources(uuid)')::text),
 (to_regprocedure('days_private.routine_profile_delete()')::text)
) v(obj) where obj is not null;
