begin;
create domain public.days_color as text check (value in ('primary','blue','success','warning','error','purple','muted'));

create table public.calendars (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  name text not null default 'DAYS 개인 캘린더',
  source_type text not null default 'personal' check (source_type in ('personal','google')),
  color public.days_color not null default 'primary',
  timezone text not null default 'Asia/Seoul',
  read_only boolean not null default false,
  external_calendar_id text, external_account_id text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(user_id,id)
);
create unique index days_personal on public.calendars(user_id) where source_type='personal';

create table public.event_categories (
  user_id uuid not null references auth.users on delete cascade,
  id text not null, name text not null check (length(btrim(name)) between 1 and 40),
  color public.days_color not null, built_in boolean not null default false,
  primary key(user_id,id), unique(user_id,name)
);

create table public.events (
  id uuid primary key, user_id uuid not null, calendar_id uuid not null, category_id text,
  title text not null check (length(btrim(title)) between 1 and 200),
  description text, location text, color public.days_color,
  all_day boolean not null, start_at timestamptz, end_at timestamptz,
  start_date date, end_date date, timezone text not null,
  recurrence_rule text, cutoff date,
  parent_id uuid, original_day date, cancelled boolean not null default false,
  reminder_minutes integer check (reminder_minutes between 0 and 40320),
  source_type text not null default 'personal' check (source_type in ('personal','google')),
  external_event_id text, external_revision text, last_synced_at timestamptz,
  sync_status text not null default 'local',
  revision integer not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(user_id,id), unique(parent_id,original_day),
  foreign key(user_id,calendar_id) references public.calendars(user_id,id) on delete cascade,
  foreign key(user_id,category_id) references public.event_categories(user_id,id) on delete set null (category_id),
  foreign key(user_id,parent_id) references public.events(user_id,id) on delete cascade,
  check ((all_day and start_date is not null and end_date is not null and start_date<end_date
          and start_at is null and end_at is null and isfinite(start_date) and isfinite(end_date))
      or (not all_day and start_at is not null and end_at is not null and start_at<end_at
          and start_date is null and end_date is null and isfinite(start_at) and isfinite(end_at))),
  check ((parent_id is null and original_day is null and not cancelled)
     or (parent_id is not null and parent_id<>id and original_day is not null and recurrence_rule is null)),
  check (recurrence_rule is null or recurrence_rule ~ '^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY);INTERVAL=[1-9][0-9]{0,2}(;BYDAY=MO,TU,WE,TH,FR)?(;COUNT=[1-9][0-9]{0,3}|;UNTIL=[0-9]{8}(T[0-9]{6}Z)?)?$')
);
create index events_time on public.events(user_id,start_at,end_at) where not all_day;
create index events_day on public.events(user_id,start_date,end_date) where all_day;
create index events_series on public.events(user_id,cutoff) where recurrence_rule is not null;
create index events_categories on public.events(user_id,category_id);

create function days_private.seed_calendar(owner_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  insert into public.calendars(user_id) values (owner_id);
  insert into public.event_categories(user_id,id,name,color,built_in) values
    (owner_id,'personal','개인','primary',true),(owner_id,'work','업무','blue',true),
    (owner_id,'trip','여행','success',true),(owner_id,'study','공부','purple',true),
    (owner_id,'exercise','운동','warning',true),(owner_id,'meeting','약속','error',true),
    (owner_id,'anniversary','기념일','primary',true),(owner_id,'other','기타','muted',true);
end $$;
revoke all on function days_private.seed_calendar(uuid) from public,anon,authenticated;
create function days_private.add_calendar() returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform days_private.seed_calendar(new.id);
  return new;
end $$;
revoke all on function days_private.add_calendar() from public,anon,authenticated;
create trigger days_signup_calendar after insert on auth.users for each row execute function days_private.add_calendar();
select days_private.seed_calendar(id) from auth.users;

alter table public.calendars enable row level security;
alter table public.event_categories enable row level security;
alter table public.events enable row level security;
revoke all on public.calendars,public.events,public.event_categories from public,anon,authenticated;
grant select on public.calendars,public.events,public.event_categories to authenticated;
grant insert,update,delete on public.events to authenticated;
grant insert,delete,update(color) on public.event_categories to authenticated;
create policy calendar_read on public.calendars for select to authenticated
  using (user_id=(select days_private.days_active_user()));
create policy category_read on public.event_categories for select to authenticated
  using (user_id=(select days_private.days_active_user()));
create policy category_add on public.event_categories for insert to authenticated
  with check (user_id=(select days_private.days_active_user()) and not built_in);
create policy category_edit on public.event_categories for update to authenticated
  using (user_id=(select days_private.days_active_user()));
create policy category_remove on public.event_categories for delete to authenticated
  using (user_id=(select days_private.days_active_user()) and not built_in);
create policy event_owner on public.events for all to authenticated
  using (user_id=(select days_private.days_active_user()) and source_type='personal'
    and calendar_id in (select id from public.calendars where source_type='personal' and not read_only))
  with check (user_id=(select days_private.days_active_user()) and source_type='personal'
    and calendar_id in (select id from public.calendars where source_type='personal' and not read_only));

create function days_private.check_event() returns trigger language plpgsql set search_path='' as $$
begin
  if not exists(select 1 from pg_catalog.pg_timezone_names where name=new.timezone) then
    raise exception 'invalid timezone';
  end if;
  if tg_op='UPDATE' then
    new.revision:=old.revision+1;
    new.updated_at:=now();
  end if;
  return new;
end $$;
create trigger days_event_validate before insert or update on public.events for each row execute function days_private.check_event();

-- Keyset pages contain whole series plus the exceptions that affect this window.
create function public.days_event_page(p_from date,p_to date,p_zone text,p_after uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$
  with candidates as (
    select e.* from public.events e
    where p_to>p_from and p_to-p_from<=62 and
      ((all_day and start_date<p_to and (end_date>p_from or recurrence_rule is not null))
       or (not all_day and start_at<(p_to::timestamp at time zone p_zone)
         and (end_at>(p_from::timestamp at time zone p_zone) or recurrence_rule is not null))
       or (original_day between p_from-2 and p_to+2))
  ), page as (
    select e.* from public.events e
    where e.parent_id is null and (p_after is null or e.id>p_after)
      and e.id in (select coalesce(parent_id,id) from candidates)
    order by e.id limit 100
  )
  select coalesce(jsonb_agg(to_jsonb(p)||jsonb_build_object('exceptions',
    coalesce((select jsonb_agg(to_jsonb(x)) from public.events x where x.parent_id=p.id
      and ((x.original_day between p_from-2-coalesce(p.end_date-p.start_date,
        ceil(extract(epoch from (p.end_at-p.start_at))/86400)::integer) and p_to+2)
      or x.id in (select id from candidates))), '[]'::jsonb)) order by p.id),'[]'::jsonb) from page p
$$;

-- A single RPC owns the series lock, version check and all sibling changes.
create function public.days_write_event(p_id uuid,p_revision integer,p_scope text,p_day date,p_data jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare
  owner_id uuid:=days_private.days_active_user();
  cal uuid;
  original public.events;
  item public.events;
  target uuid;
begin
  if owner_id is null or p_scope is null or p_scope not in ('all','one','future') then raise exception 'invalid request'; end if;
  select id into strict cal from public.calendars where user_id=owner_id and source_type='personal' and not read_only;
  if p_revision=0 then
    if p_data is null or p_scope<>'all' then raise exception 'invalid creation'; end if;
    target:=p_id;
  else
    select * into original from public.events where id=p_id and parent_id is null for update;
    if not found or original.revision is distinct from p_revision then raise exception 'stale event' using errcode='P0002'; end if;
    if p_scope<>'all' and (original.recurrence_rule is null or p_day is null) then raise exception 'invalid scope'; end if;
    if p_scope='all' and p_data is null then
      delete from public.events where id=p_id;
      return p_id;
    end if;
    if p_scope='one' then
      delete from public.events where parent_id=p_id and original_day=p_day;
      update public.events set updated_at=now() where id=p_id;
    elsif p_scope='future' then
      delete from public.events where parent_id=p_id and original_day>=p_day;
      update public.events set cutoff=p_day where id=p_id;
      if p_data is null then return p_id; end if;
    else
      delete from public.events where parent_id=p_id;
    end if;
    target:=case when p_scope='all' then p_id else gen_random_uuid() end;
  end if;
  if p_data is null then item:=original;
  else item:=jsonb_populate_record(null::public.events,p_data); end if;
  if p_revision>0 and p_scope='all' then
    update public.events set title=item.title,description=item.description,location=item.location,
      category_id=item.category_id,color=item.color,timezone=item.timezone,all_day=item.all_day,
      start_at=item.start_at,end_at=item.end_at,start_date=item.start_date,end_date=item.end_date,
      recurrence_rule=item.recurrence_rule,reminder_minutes=item.reminder_minutes
    where id=p_id;
  else
    insert into public.events(id,user_id,calendar_id,title,description,location,category_id,color,
      timezone,all_day,start_at,end_at,start_date,end_date,recurrence_rule,reminder_minutes,
      parent_id,original_day,cancelled)
    values(target,owner_id,cal,item.title,item.description,item.location,item.category_id,item.color,
      item.timezone,item.all_day,item.start_at,item.end_at,item.start_date,item.end_date,
      case when p_scope<>'one' then item.recurrence_rule end,item.reminder_minutes,
      case when p_scope='one' then p_id end,case when p_scope='one' then p_day end,p_data is null);
  end if;
  return target;
end $$;
revoke all on function public.days_event_page(date,date,text,uuid),public.days_write_event(uuid,integer,text,date,jsonb) from public,anon;
grant execute on function public.days_event_page(date,date,text,uuid),public.days_write_event(uuid,integer,text,date,jsonb) to authenticated;
commit;
