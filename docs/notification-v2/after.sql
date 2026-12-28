select column_name,column_default from information_schema.columns where table_schema='public'
and table_name='notification_preferences' and column_name in ('enabled','hide_content');
select has_function_privilege('authenticated','public.days_notice_route(uuid,text)','execute') signed_in,
 has_function_privilege('anon','public.days_notice_route(uuid,text)','execute') anonymous;
select to_regclass('public.days_notice_one_occurrence') unique_index;
select enabled,count(*) from public.notification_preferences group by enabled;
select count(*) active_routes from public.days_notice_targets();
select count(*) as history_count from public.notification_history;
select status,count(*) from public.notification_jobs where scheduled_at>now()-interval '24 hours' group by status;
select count(*) duplicate_routes from (select token from public.notification_devices where active group by token having count(*)>1) t;
