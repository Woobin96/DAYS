-- Expect three tables with RLS and three primary keys.
select c.relname,c.relrowsecurity,pg_get_constraintdef(k.oid) as pk
from pg_class c join pg_constraint k on k.conrelid=c.oid and k.contype='p'
where c.relnamespace='days_private'::regnamespace and c.relname in ('routines','routine_periods','routine_logs');
select to_regprocedure('public.days_routine(text,jsonb)') as app_rpc,
 to_regprocedure('public.days_routine_sources(uuid)') as server_rpc,
 exists(select from pg_trigger where tgrelid='public.profiles'::regclass and tgname='routine_profile_delete' and tgenabled='O') as cleanup;
