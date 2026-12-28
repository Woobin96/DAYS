begin;
-- Existing account choices, empty offsets and sent history are left intact.
alter table public.notification_preferences alter column enabled set default true,
 add column if not exists hide_content boolean not null default false;
alter table public.notification_history add column if not exists occurrence_key text;
create unique index if not exists days_notice_one_occurrence
 on public.notification_history(user_id,kind,source,calendar_id,occurrence_key)
 where occurrence_key is not null;

-- Serialize token rotation. Keep the device ID and registered_at for an unchanged route.
-- Retire a previous account's token without cascading deletes to its delivery ledger.
create or replace function public.days_notice_route(p_owner uuid,p_token text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
 u uuid:=days_private.days_active_user();
 sid uuid:=(auth.jwt()->>'session_id')::uuid;
 existing uuid;
begin
 if u is null or sid is null or p_owner is distinct from u then
   raise exception 'Invalid session' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(sid::text,28001));
 if p_token is null then
   update public.notification_devices set active=false where session_id=sid and user_id=u and active;
   return false;
 end if;
 if p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$' then raise exception 'Invalid token'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_token,28002));
 insert into public.notification_preferences(user_id) values(u) on conflict do nothing;
 select id into existing from public.notification_devices
 where user_id=u and session_id=sid for update;
 update public.notification_devices set active=false,token='retired:'||id::text
 where token=p_token and user_id<>u;
 if existing is null then
   update public.notification_devices set session_id=sid,active=true,registered_at=now()
   where user_id=u and token=p_token;
   if not found then
     insert into public.notification_devices(user_id,session_id,token) values(u,sid,p_token);
   end if;
 else
   update public.notification_devices set active=false,token='retired:'||id::text
   where user_id=u and token=p_token and id<>existing;
   update public.notification_devices set active=true,token=p_token,registered_at=now()
   where id=existing and (not active or token<>p_token);
 end if;
 return true;
end $$;
revoke all on function public.days_notice_route(uuid,text) from public,anon;
grant execute on function public.days_notice_route(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
