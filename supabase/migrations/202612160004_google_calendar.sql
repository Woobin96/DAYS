begin;

create table public.google_calendar_connections (
 user_id uuid primary key references auth.users(id) on delete cascade,
 id uuid not null default gen_random_uuid() unique,
 account text not null unique,
 auto_sync boolean not null default true,
 default_calendar text, problem text, connected_at timestamptz not null default now(),
 unique(user_id,id)
);
create table public.google_calendars (
 user_id uuid not null, connection_id uuid not null, calendar_id text not null,
 name text not null, color text not null, zone text not null,
 is_primary boolean not null, role text not null, selected boolean not null default false,
 last_success timestamptz, problem text, window_start date, window_end date,
 primary key(user_id,connection_id,calendar_id),
 foreign key(user_id,connection_id) references public.google_calendar_connections(user_id,id) on delete cascade
);
create table public.google_calendar_events (
 user_id uuid not null, connection_id uuid not null, calendar_id text not null,
 event_id text not null, payload jsonb not null,
 first_day date not null, last_day date not null,
 primary key(user_id,connection_id,calendar_id,event_id),
 foreign key(user_id,connection_id,calendar_id) references public.google_calendars on delete cascade
);
create index gc_dates on public.google_calendar_events(user_id,first_day,last_day);
create unique index gc_instance on public.google_calendar_events(user_id,connection_id,calendar_id,(payload->>'recurringEventId'),(payload->>'original'))
 where payload->>'recurringEventId' is not null and payload->>'original' is not null;
create table public.google_calendar_event_links (
 user_id uuid not null, connection_id uuid not null, calendar_id text not null,
 local_id uuid not null, event_id text not null, created_at timestamptz not null default now(),
 primary key(user_id,connection_id,local_id),
 unique(user_id,connection_id,calendar_id,event_id),
 foreign key(user_id,local_id) references public.events(user_id,id) on delete cascade,
 foreign key(user_id,connection_id,calendar_id) references public.google_calendars on delete cascade
);

-- Server-only tables. No grants or policies for authenticated or anon.
create table public.google_calendar_vault (
 user_id uuid primary key, connection_id uuid not null, cipher text not null,
 foreign key(user_id,connection_id) references public.google_calendar_connections(user_id,id) on delete cascade
);
create table public.google_calendar_sync_state (
 user_id uuid not null, connection_id uuid not null, calendar_id text not null, cursor_cipher text not null,
 primary key(user_id,connection_id,calendar_id),
 foreign key(user_id,connection_id,calendar_id) references public.google_calendars on delete cascade
);
create table public.google_calendar_oauth (
 user_id uuid primary key references auth.users(id) on delete cascade,
 digest text not null unique, proof text not null, session_id uuid not null,
 target text not null, cipher text not null, stage text not null check(stage in ('start','finish')),
 expires timestamptz not null
);
create table public.google_calendar_locks (
 user_id uuid primary key references auth.users(id) on delete cascade,
 lease uuid not null, expires timestamptz not null
);
do $$
declare t text;
begin
 foreach t in array array['google_calendar_connections','google_calendars','google_calendar_events',
 'google_calendar_event_links','google_calendar_vault','google_calendar_sync_state','google_calendar_oauth','google_calendar_locks'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select,insert,update,delete on public.%I to service_role',t);
  if t in ('google_calendar_connections','google_calendars','google_calendar_events','google_calendar_event_links') then
   execute format('grant select on public.%I to authenticated',t);
   execute format('create policy gc_owner on public.%I for select to authenticated using(user_id=(select days_private.days_active_user()))',t);
  end if;
 end loop;
end $$;

create function public.days_gc_lock(owner_id uuid, ticket uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 insert into public.google_calendar_locks values(owner_id,ticket,now()+interval '120 seconds')
 on conflict(user_id) do update set lease=excluded.lease,expires=excluded.expires
 where public.google_calendar_locks.expires<now();
 return found;
end $$;

-- Mutations here are fenced by the caller's lease. Cursors move only with a committed snapshot.
create function public.days_gc_commit(owner_id uuid,ticket uuid,op text,body jsonb)
returns void language plpgsql security invoker set search_path='' as $$
declare cid uuid; cal text:=body->>'calendar'; item jsonb; enabled boolean; target text;
begin
 perform 1 from public.google_calendar_locks where user_id=owner_id and lease=ticket and expires>now() for update;
 if not found then raise exception 'expired lease'; end if;
 select id into cid from public.google_calendar_connections where user_id=owner_id for update;
 if op='disconnect' then
  delete from public.google_calendar_connections where user_id=owner_id;
  delete from public.google_calendar_oauth where user_id=owner_id;
  return;
 end if;
 if op='connect' then
  if cid is null then
   insert into public.google_calendar_connections(user_id,account) values(owner_id,body->>'account') returning id into cid;
  elsif not exists(select 1 from public.google_calendar_connections where id=cid and account=body->>'account') then
   raise exception 'different account';
  end if;
  insert into public.google_calendar_vault values(owner_id,cid,body->>'cipher')
   on conflict(user_id) do update set cipher=excluded.cipher;
 elsif cid is null or cid is distinct from (body->>'connection')::uuid then
  raise exception 'missing connection';
 end if;
 if op in ('connect','list') then
  update public.google_calendar_connections set problem=null where user_id=owner_id;
  for item in select value from jsonb_array_elements(body->'items') loop
   insert into public.google_calendars(user_id,connection_id,calendar_id,name,color,zone,is_primary,role)
    values(owner_id,cid,item->>'id',item->>'name',item->>'color',item->>'zone',(item->>'primary')::boolean,item->>'role')
    on conflict(user_id,connection_id,calendar_id) do update set name=excluded.name,color=excluded.color,
    zone=excluded.zone,is_primary=excluded.is_primary,role=excluded.role,
    selected=public.google_calendars.selected and excluded.role in ('reader','writer','owner');
  end loop;
  delete from public.google_calendars c where c.user_id=owner_id and not exists(
    select 1 from jsonb_array_elements(body->'items') j where j->>'id'=c.calendar_id);
 elsif op='settings' then
  if body ? 'auto' then update public.google_calendar_connections set auto_sync=(body->>'auto')::boolean where user_id=owner_id; end if;
  if body ? 'selected' then
   enabled:=(body->>'selected')::boolean;
   update public.google_calendars set selected=enabled where user_id=owner_id and calendar_id=cal
    and (not enabled or role in ('reader','writer','owner'));
   if not found then raise exception 'invalid selection'; end if;
  end if;
  if body ? 'target' then
   target:=body->>'target';
   if target is not null and not exists(select 1 from public.google_calendars where user_id=owner_id and
    calendar_id=target and selected and role in ('owner','writer')) then raise exception 'invalid default'; end if;
   update public.google_calendar_connections set default_calendar=target where user_id=owner_id;
  end if;
 elsif op='snapshot' then
  perform 1 from public.google_calendars where user_id=owner_id and calendar_id=cal and selected;
  if not found then raise exception 'not selected'; end if;
  if body ? 'rows' then
   delete from public.google_calendar_events where user_id=owner_id and calendar_id=cal;
   insert into public.google_calendar_events
    select owner_id,cid,cal,j->>'id',j,(j->>'first')::date,(j->>'last')::date from jsonb_array_elements(body->'rows') j;
  end if;
  insert into public.google_calendar_sync_state values(owner_id,cid,cal,body->>'cursor')
   on conflict(user_id,connection_id,calendar_id) do update set cursor_cipher=excluded.cursor_cipher;
  update public.google_calendars set window_start=(body->>'start')::date,window_end=(body->>'end')::date,
    last_success=now(),problem=null where user_id=owner_id and calendar_id=cal;
  return;
 else raise exception 'unknown operation';
 end if;
 delete from public.google_calendar_events e using public.google_calendars c where c.user_id=owner_id
 and c.user_id=e.user_id and c.calendar_id=e.calendar_id and not c.selected;
 delete from public.google_calendar_sync_state s using public.google_calendars c where c.user_id=owner_id
 and c.user_id=s.user_id and c.calendar_id=s.calendar_id and not c.selected;
 update public.google_calendars set last_success=null,problem=null,window_start=null,window_end=null where user_id=owner_id and not selected;
 update public.google_calendar_connections a set default_calendar=null where a.user_id=owner_id and not exists(
  select 1 from public.google_calendars c where c.user_id=owner_id and c.calendar_id=a.default_calendar
  and c.selected and c.role in ('writer','owner'));
end $$;
revoke all on function public.days_gc_lock(uuid,uuid),public.days_gc_commit(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.days_gc_lock(uuid,uuid),public.days_gc_commit(uuid,uuid,text,jsonb) to service_role;
insert into public.legal_documents(kind,version,purpose) values
 ('terms','draft-2026.12.16-gc','required'),('privacy','draft-2026.12.16-gc','notice');
commit;
