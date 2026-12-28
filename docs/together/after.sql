-- Read only. Expect seven private tables and one signal table, all RLS enabled.
select oid::regclass,relrowsecurity from pg_class
 where (relnamespace='days_private'::regnamespace and relname in
 ('couples','members','invites','invite_checks','entries','shared_events','activity'))
 or oid='public.together_signal'::regclass;
select to_regprocedure('public.days_together(text,jsonb)') as client_rpc,
       to_regprocedure('public.days_together_sources(uuid)') as server_rpc;
select tgname,tgenabled from pg_trigger where tgname='together_profile' and tgrelid='public.profiles'::regclass;
select indexdef from pg_indexes where schemaname='days_private' and indexname='together_one_active';
select id,public,file_size_limit,allowed_mime_types from storage.buckets where id='days-diary';
-- Expect one public signal table, no private tables.
select schemaname,tablename from pg_publication_tables
 where pubname='supabase_realtime' and (tablename='together_signal' or schemaname='days_private');
-- Both aggregates must be zero. No personal details in output.
select count(*) as duplicate_memberships from (
 select user_id from days_private.members where left_at is null group by user_id having count(*)>1
) d;
select count(*) as invalid_pairs from days_private.couples c where
 (select count(*) from days_private.members m where m.couple_id=c.id and m.left_at is null)
 <> case when c.ended_at is null then 2 else 0 end;
