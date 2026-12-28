-- Read only. No tokens, message content, or Vault material.
select table_name,column_name,column_default from information_schema.columns
where table_schema='public' and table_name in ('notification_preferences','notification_history','notification_devices')
order by table_name,ordinal_position;
select to_regprocedure('public.days_notice_device(text,boolean)') legacy_device,
 to_regprocedure('public.days_notice_sources(uuid)') sources,
 to_regprocedure('public.days_notice_targets()') targets,
 to_regprocedure('public.days_notice_route(uuid,text)') v2;
select enabled,count(*) from public.notification_preferences group by enabled;
select kind,count(*) from public.notification_rules where cardinality(offsets)=0 and custom_day is null group by kind;
select count(*) as history_count from public.notification_history;
-- Requires pg_cron. Do not schedule another job.
select jobname,schedule,active from cron.job where jobname='days-notifications';
