begin;
-- Event links require an events FK and disappear on delete. This mapping must
-- survive a D-Day deletion until the matching Google deletion is confirmed.
create table public.google_dday_links (
 user_id uuid not null, connection_id uuid not null, dday_id uuid not null,
 calendar_id text, event_id text, generation uuid not null default gen_random_uuid(),
 pending boolean not null default true, removing boolean not null default false,
 primary key(user_id, connection_id, dday_id),
 unique(user_id,connection_id,calendar_id,event_id),
 foreign key(user_id,connection_id) references public.google_calendar_connections(user_id,id) on delete cascade,
 check(event_id is null or calendar_id is not null)
);
grant select(user_id,id,title,target_date,annual,leap_day_policy) on public.dday_items to service_role;
alter table public.google_dday_links enable row level security;
revoke all on public.google_dday_links from public,anon,authenticated;
grant select on public.google_dday_links to authenticated;
grant select,insert,update,delete on public.google_dday_links to service_role;
create policy dday_link_owner on public.google_dday_links for select to authenticated
 using(user_id=(select days_private.days_active_user()));

create function days_private.queue_google_dday() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
   -- A worker claims an event ID before any network write.
   delete from public.google_dday_links where user_id=old.user_id and dday_id=old.id and event_id is null;
   update public.google_dday_links set removing=true,pending=true,generation=gen_random_uuid()
    where user_id=old.user_id and dday_id=old.id;
   return old;
 end if;
 insert into public.google_dday_links as l(user_id,connection_id,dday_id,calendar_id)
 select c.user_id,c.id,new.id,coalesce(c.default_calendar,(
   select g.calendar_id from public.google_calendars g
    where g.user_id=c.user_id and g.connection_id=c.id and g.selected and g.is_primary
     and g.role in ('writer','owner') limit 1))
 from public.google_calendar_connections c where c.user_id=new.user_id
 on conflict(user_id,connection_id,dday_id) do update set
   pending=true,removing=false,generation=gen_random_uuid(),
   calendar_id=coalesce(l.calendar_id,excluded.calendar_id);
 return new;
end $$;
revoke all on function days_private.queue_google_dday() from public,anon,authenticated;
create trigger dday_google_queue after insert or update of title,target_date,annual,leap_day_policy or delete
 on public.dday_items for each row execute function days_private.queue_google_dday();
commit;
