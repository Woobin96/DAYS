-- Read only. Never use service_role to simulate a normal user.
-- Expect zero rows. Neither anon nor authenticated may operate directly on private tables.
select role_name,relname,relrowsecurity from pg_class cross join (values ('anon'),('authenticated')) r(role_name)
 where relnamespace='days_private'::regnamespace and relname in
 ('couples','members','invites','invite_checks','entries','shared_events','activity')
 and (not relrowsecurity or has_table_privilege(role_name,oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'));
-- Expect client_rpc only for authenticated among app roles, server_rpc only for service_role.
select role_name,has_function_privilege(role_name,'public.days_together(text,jsonb)','EXECUTE') as client_rpc,
 has_function_privilege(role_name,'public.days_together_sources(uuid)','EXECUTE') as server_rpc
 from (values ('anon'),('authenticated'),('service_role')) r(role_name);
-- Expect true, false, false.
select has_table_privilege('authenticated','public.together_signal','SELECT') as own_signal,
 has_table_privilege('authenticated','public.together_signal','INSERT,UPDATE,DELETE') as write_signal,
 has_table_privilege('anon','public.together_signal','SELECT,INSERT,UPDATE,DELETE') as anonymous_signal;
-- Check together_signal_read, diary_read, diary_upload, restrictive together_history.
-- Review ALL existing policies for grants on other buckets or unrestricted reads/writes.
select schemaname,tablename,policyname,permissive,cmd,roles,qual,with_check from pg_policies
 where (schemaname,tablename) in (('public','together_signal'),('public','notification_history'),('storage','objects'))
 order by schemaname,tablename,policyname;
