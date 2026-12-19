begin;
create table public.notification_preferences(
 user_id uuid primary key references auth.users on delete cascade,
 enabled boolean not null default false, calendar boolean not null default true, dday boolean not null default true, task boolean not null default true,
 sound boolean not null default true, vibration boolean not null default true, badge boolean not null default true,
 quiet boolean not null default false, starts time not null default '22:00', ends time not null default '07:00',
 zone text not null default 'Asia/Seoul', changed timestamptz not null default now());
create table public.notification_rules(
 user_id uuid references auth.users on delete cascade, kind text check(kind in ('calendar','dday','task','google')),
 source text check(length(source) between 1 and 2048), calendar_id text default '',
 offsets integer[] not null default '{}' check(cardinality(offsets)<=16 and 0<=all(offsets) and 525600>=all(offsets)),
 clock time not null default '09:00', custom_day date, annual boolean not null default false, changed timestamptz not null default now(),
 primary key(user_id,kind,source,calendar_id));
create table public.notification_devices(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users on delete cascade,
 registered_at timestamptz not null default now(), session_id uuid unique not null, token text unique not null, active boolean not null default true,
 unique(user_id,id));
create table public.notification_history(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
 kind text not null, source text not null,calendar_id text not null, day date not null,
 title text not null, detail text not null, scheduled_at timestamptz not null, read_at timestamptz,
 unique(user_id,kind,source,calendar_id,scheduled_at),unique(user_id,id));
create index notification_feed on public.notification_history(user_id,scheduled_at desc,id);
create table public.notification_jobs(
 id uuid primary key default gen_random_uuid(), user_id uuid not null, device uuid not null, history uuid not null,
 scheduled_at timestamptz not null, status text not null default 'sending', attempts int not null default 1,
 ticket text, result text, updated timestamptz not null default now(), unique(device,history),
 foreign key(user_id,device) references public.notification_devices(user_id,id) on delete cascade,
 foreign key(user_id,history) references public.notification_history(user_id,id) on delete cascade);
create index notification_receipts on public.notification_jobs(status,updated);
do $$ declare t text; begin
 foreach t in array array['notification_preferences','notification_rules','notification_devices','notification_history','notification_jobs'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select,insert,update,delete on public.%I to service_role',t);
 if t in ('notification_rules','notification_preferences','notification_history') then
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy notice_owner on public.%I using(user_id=(select days_private.days_active_user())) with check(user_id=(select days_private.days_active_user()))',t);
 end if;
 end loop;
end $$;
grant insert,update on public.notification_preferences,public.notification_rules to authenticated;
grant update(read_at) on public.notification_history to authenticated;

create function days_private.validate_notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 new.changed=clock_timestamp();
 if tg_table_name='notification_preferences' then
   if not exists(select from pg_timezone_names where name=new.zone) then raise exception 'zone'; end if;
 elsif array_position(new.offsets,null) is not null or (new.kind='dday' and exists(select from unnest(new.offsets) x where x%1440<>0)) then raise exception 'offset';
 elsif not (case new.kind
 when 'calendar' then exists(select from public.events where user_id=new.user_id and id=new.source::uuid and parent_id is null)
 when 'dday' then exists(select from public.dday_items where user_id=new.user_id and id=new.source::uuid)
 when 'task' then exists(select from public.task_items where user_id=new.user_id and id=new.source::uuid)
 when 'google' then exists(select from public.google_calendar_events where user_id=new.user_id and event_id=new.source and calendar_id=new.calendar_id)
 else false end) or (new.kind<>'google' and new.calendar_id<>'') then raise exception 'source'; end if;
 return new;
end $$;
create trigger check_pref before insert or update on public.notification_preferences for each row execute function days_private.validate_notice();
create trigger check_rule before insert or update on public.notification_rules for each row execute function days_private.validate_notice();

create function days_private.clean_notice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_argv[0]='google' then delete from public.notification_rules where user_id=old.user_id and kind='google' and calendar_id=old.calendar_id;
 else delete from public.notification_rules where user_id=old.user_id and kind=tg_argv[0] and source=old.id::text; end if;
 return old;
end $$;
create trigger clear_notices after delete on public.events for each row execute function days_private.clean_notice('calendar');
create trigger clear_notices after delete on public.task_items for each row execute function days_private.clean_notice('task');
create trigger clear_notices after delete on public.dday_items for each row execute function days_private.clean_notice('dday');
create trigger clear_notices after delete on public.google_calendars for each row execute function days_private.clean_notice('google');

-- One remote delivery route per verified Supabase session. Token never returned to a client.
create function public.days_notice_device(p_token text default null,p_check boolean default false) returns boolean
language plpgsql security definer set search_path='' as $$
declare u uuid:=days_private.days_active_user(); sid uuid:=(auth.jwt()->>'session_id')::uuid;
begin
 if u is null or sid is null then raise exception 'session'; end if;
 if not p_check then
 delete from public.notification_devices where session_id=sid and user_id=u;
 if p_token is not null then
 if p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$' then raise exception 'token'; end if;
 delete from public.notification_devices d where d.token=p_token and
 (not d.active or not exists(select from auth.sessions s where s.id=d.session_id and (s.not_after is null or s.not_after>now())));
 insert into public.notification_devices(user_id,session_id,token) values(u,sid,p_token);
 end if;
 end if;
 return exists(select from public.notification_devices where session_id=sid and user_id=u and active);
end $$;
create function public.days_notice_targets() returns table(id uuid,user_id uuid,token text,registered_at timestamptz)
language sql security definer set search_path='' as $$
 select d.id,d.user_id,d.token,d.registered_at from public.notification_devices d join auth.sessions s on s.id=d.session_id and s.user_id=d.user_id
 where active and (s.not_after is null or s.not_after>now())
$$;

-- The same live source snapshot drives phone scheduling and the cron worker.
create function public.days_notice_sources(owner_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if current_setting('role') <> 'service_role' and owner_id is distinct from days_private.days_active_user() then raise exception 'owner'; end if;
 return (select coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object('item',case r.kind
 when 'calendar' then (select to_jsonb(e)||jsonb_build_object('exceptions',coalesce((select jsonb_agg(x) from public.events x where x.user_id=owner_id and x.parent_id=e.id),'[]')) from public.events e where e.user_id=owner_id and e.id=r.source::uuid)
 when 'task' then (select to_jsonb(t)||jsonb_build_object('exceptions',coalesce((select jsonb_agg(x) from public.task_occurrences x where x.user_id=owner_id and x.id=t.id),'[]')) from public.task_items t where t.user_id=owner_id and t.id=r.source::uuid)
 when 'dday' then (select to_jsonb(d) from public.dday_items d where d.user_id=owner_id and d.id=r.source::uuid)
 when 'google' then (select payload from public.google_calendar_events where user_id=owner_id and calendar_id=r.calendar_id and event_id=r.source)
 end)),'[]') from public.notification_rules r where r.user_id=owner_id);
end $$;
revoke all on function public.days_notice_targets(),public.days_notice_device(text,boolean),public.days_notice_sources(uuid) from public,anon,authenticated;
grant execute on function public.days_notice_targets(),public.days_notice_sources(uuid) to service_role;
grant execute on function public.days_notice_device(text,boolean),public.days_notice_sources(uuid) to authenticated;
insert into public.legal_documents(kind,version,purpose) values ('terms','draft-2026.12.17-notice','required'),('privacy','draft-2026.12.17-notice','notice');
commit;
