-- Read only. Missing prerequisites must be resolved first.
select to_regprocedure('public.days_friend_collection(uuid)') as collection,
 to_regprocedure('public.days_friend_seen(uuid,text)') as seen,
 to_regprocedure('days_private.days_active_user()') as session_check,
 to_regclass('public.friend_attendance') as already_installed;
select table_name,column_name from information_schema.columns where table_schema='public'
and table_name='profiles' and column_name like 'character_%';
select c.relname,c.relrowsecurity,has_table_privilege('authenticated',c.oid,'INSERT') as can_insert
from pg_class c where c.relnamespace='public'::regnamespace and c.relname in
('profiles','friend_task_completions','friend_unlocks','friend_basic_unlocks','friend_attendance','friend_admin_entitlements');
select tablename,policyname,cmd,qual from pg_policies where schemaname='public' and (tablename like 'friend_%' or tablename='profiles');
select tgname,pg_get_triggerdef(oid) from pg_trigger where tgname like 'days_friend%';
select routine_name,grantee,privilege_type from information_schema.routine_privileges where routine_schema='public' and routine_name like 'days_friend%';
select (select count(*) from public.friend_task_completions) tasks,
(select count(*) from public.friend_unlocks) secrets,
(select count(*) from public.profiles where character_id is not null) equipped;
