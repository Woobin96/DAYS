-- Read only. Run as SQL Editor administrator. Stop on missing dependencies or collisions.
select current_database(), current_user,
       to_regclass('supabase_migrations.schema_migrations') as cli_history,
       to_regprocedure('days_private.days_active_user()') as active_session,
       to_regprocedure('public.days_write_event(uuid,integer,text,date,jsonb)') as write_event,
       to_regprocedure('public.days_notice_sources(uuid)') as notification_sources;
-- If cli_history exists, run separately and compare against manual SQL Editor history.
-- select version from supabase_migrations.schema_migrations order by version;

-- Expect no missing columns.
with required(relation, col) as (values
 ('profiles','character_id'),('profiles','nickname'),('events','cutoff'),
 ('events','revision'),('events','original_day'),('events','recurrence_rule'),
 ('google_calendar_event_links','local_id'),('notification_preferences','timed_minutes'),
 ('notification_preferences','default_clock'),('notification_preferences','hide_content'),
 ('notification_history','occurrence_key'),('notification_history','calendar_id'))
select * from required r where not exists (
 select from information_schema.columns c where c.table_schema='public'
 and c.table_name=r.relation and c.column_name=r.col);

-- Check the actual shape before LIKE copies defaults and check constraints.
select column_name,data_type,is_nullable,column_default from information_schema.columns
where table_schema='public' and table_name='events' order by ordinal_position;
select conname,pg_get_constraintdef(oid) from pg_constraint where conrelid='public.events'::regclass;

-- Expect no collisions, including a previous partial/manual installation.
select name from unnest(array['days_private.couples','days_private.members','days_private.invites',
 'days_private.invite_checks','days_private.entries','days_private.shared_events',
 'days_private.activity','public.together_signal','days_private.together_one_active']) name
 where to_regclass(name) is not null;
select pronamespace::regnamespace,proname from pg_proc where
 (pronamespace='public'::regnamespace and proname in ('days_together','days_together_sources')) or
 (pronamespace='days_private'::regnamespace and proname in
 ('ping','archive_pair','profile_signal','diary_access','write_shared','current_pair'));
select id,public from storage.buckets where id='days-diary';
select tgname from pg_trigger where tgname='together_profile' and tgrelid='public.profiles'::regclass;

-- Both tables must enforce RLS. Review broad permissive policies before proceeding.
select oid::regclass,relrowsecurity from pg_class
 where oid in ('storage.objects'::regclass,'public.notification_history'::regclass);
select schemaname,tablename,policyname,roles,cmd,qual,with_check from pg_policies
 where (schemaname,tablename) in (('storage','objects'),('public','notification_history'));
select pubname,puballtables,pubinsert,pubupdate from pg_publication where pubname='supabase_realtime';
