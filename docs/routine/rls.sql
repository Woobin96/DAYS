-- Expect zero direct grants or RLS exceptions for clients.
select c.relname,r.name from pg_class c cross join (values('anon'),('authenticated')) r(name)
where c.relnamespace='days_private'::regnamespace and c.relname in ('routines','routine_periods','routine_logs')
and (not c.relrowsecurity or has_table_privilege(r.name,c.oid,'SELECT,INSERT,UPDATE,DELETE'));
-- anon has neither RPC. authenticated has app_rpc only. Only service_role has server_rpc.
select name,has_function_privilege(name,'public.days_routine(text,jsonb)','EXECUTE') as app_rpc,
has_function_privilege(name,'public.days_routine_sources(uuid)','EXECUTE') as server_rpc
from (values('anon'),('authenticated'),('service_role')) r(name);
