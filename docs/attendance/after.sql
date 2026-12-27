-- Read only. Each mismatch count should be zero.
select count(*) as missing_ownership from public.profiles p
where character_id is not null and not days_private.friend_owned(id,character_id)
and not exists(select from public.friend_admin_entitlements where user_id=p.id and enabled);
select count(*) as premature_rewards from public.friend_basic_unlocks b
where attendance_milestone>(select count(*) from public.friend_attendance a where a.user_id=b.user_id);
select (select count(*) from public.friend_task_completions) tasks,
(select count(*) from public.friend_unlocks) secrets,
(select count(*) from public.friend_basic_unlocks where unlock_source='LEGACY') migrated;
select has_function_privilege('authenticated','public.days_friend_attend(uuid,text,boolean)','EXECUTE') as signed_in,
has_function_privilege('anon','public.days_friend_attend(uuid,text,boolean)','EXECUTE') as anonymous;
select relname,relrowsecurity,has_table_privilege('authenticated',oid,'INSERT,UPDATE,DELETE') as writable
from pg_class where relnamespace='public'::regnamespace and relname in ('friend_attendance','friend_basic_unlocks','friend_admin_entitlements');
