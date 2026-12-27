-- Apply this file alone after the profile and task migrations. No CLI history changes.
begin;
set local lock_timeout = '5s';
lock table public.task_items, public.task_occurrences in share row exclusive mode;

do $$
begin
  if not exists (select from pg_trigger where tgrelid='public.profiles'::regclass
    and tgname='days_friend_updated' and tgenabled in ('O','A'))
    or not has_column_privilege('authenticated','public.profiles','character_onboarding_completed','UPDATE')
  then raise exception 'Verify 202612230001 profile columns, grants and revision trigger first'; end if;
  if exists (select from pg_constraint where conrelid='public.profiles'::regclass and contype='c'
    and conname not in ('profiles_character_id_check','character_name_valid')
    and pg_get_constraintdef(oid) like '%character_id%') then
    raise exception 'Review custom character_id constraints before migrating';
  end if;
end $$;

-- Keep the existing name validation and revision trigger intact.
alter table public.profiles drop constraint if exists profiles_character_id_check;
alter table public.profiles add constraint profiles_character_id_check check
  (character_id in ('momo','dubu','bini','bam','pipi','peng','foxy','mung','bit','phoenix','draco','ghosty'));

-- A parent deletion must never erase a credit. Account removal must erase both tables.
-- Import historical rows only on first creation, never on a subsequent migration run.
do $$
begin
  if to_regclass('public.friend_task_completions') is null then
    create table public.friend_task_completions (
      user_id uuid not null references auth.users(id) on delete cascade,
      task_id uuid not null,
      instance_key text not null,
      first_completed_at timestamptz not null,
      credited boolean not null default true,
      primary key(user_id,task_id,instance_key)
    );
    insert into public.friend_task_completions(user_id,task_id,instance_key,first_completed_at)
      select user_id,id,'single',completed_at from public.task_items where completed_at is not null
      union all
      select user_id,id,to_char(original_date,'YYYY-MM-DD'),completed_at
        from public.task_occurrences where completed_at is not null
      on conflict do nothing;
  end if;
end $$;

create table if not exists public.friend_unlocks (
  user_id uuid not null references auth.users(id) on delete cascade,
  character_id text not null,
  unlock_threshold integer not null,
  unlocked_at timestamptz not null default now(),
  announcement_seen_at timestamptz,
  primary key(user_id,character_id),
  check ((character_id,unlock_threshold) in (('phoenix',10),('draco',30),('ghosty',50)))
);
alter table public.friend_task_completions enable row level security;
alter table public.friend_unlocks enable row level security;
revoke all on public.friend_task_completions,public.friend_unlocks from public,anon,authenticated;
grant select on public.friend_task_completions,public.friend_unlocks to authenticated;
drop policy if exists own_credits on public.friend_task_completions;
create policy own_credits on public.friend_task_completions for select to authenticated
  using (user_id=(select days_private.days_active_user()));
drop policy if exists own_unlocks on public.friend_unlocks;
create policy own_unlocks on public.friend_unlocks for select to authenticated
  using (user_id=(select days_private.days_active_user()));

create or replace function days_private.award_friends(owner_id uuid)
returns void language sql security definer set search_path='' as $$
  insert into public.friend_unlocks(user_id,character_id,unlock_threshold)
    select owner_id,id,n from (values ('phoenix',10),('draco',30),('ghosty',50)) v(id,n)
    where n <= (select count(*) from public.friend_task_completions where user_id=owner_id and credited)
    on conflict do nothing
$$;
revoke all on function days_private.award_friends(uuid) from public,anon,authenticated;
select days_private.award_friends(user_id) from
  (select distinct user_id from public.friend_task_completions) owners;

-- Match supabase/functions/_shared/occurs.ts. Validate virtual occurrences
-- before counting an INSERT, including truncated series and first partial weeks.
create or replace function days_private.friend_occurs(anchor date,r jsonb,d date)
returns boolean language plpgsql immutable set search_path='' as $$
declare
  kind text:=r->>'kind'; step int:=(r->>'interval')::int;
  delta int:=d-anchor; idx int; elapsed int; days int[];
  first_day int:=extract(isodow from anchor)::int-1;
  wd int:=extract(isodow from d)::int-1;
begin
  if r is null or anchor is null or d<anchor or d>(r->>'until')::date or step not between 1 and 999 then return false; end if;
  if kind in ('daily','weekly') then
    if kind='weekly' then step:=step*7; end if;
    if delta%step<>0 then return false; end if;
    idx:=delta/step;
  elsif kind in ('monthly','yearly') then
    elapsed:=(extract(year from d)-extract(year from anchor))::int*12+
      (extract(month from d)-extract(month from anchor))::int;
    if kind='yearly' then step:=step*12; end if;
    if elapsed%step<>0 or (anchor+make_interval(months=>elapsed))::date<>d then return false; end if;
    idx:=elapsed/step;
  else
    elapsed:=(delta+first_day)/7;
    if elapsed%step<>0 then return false; end if;
    if kind='weekday' then days:=array[0,1,2,3,4];
    elsif kind='weekend' then days:=array[5,6];
    elsif kind='custom' then
      days:=array(select distinct (v::int+6)%7 from jsonb_array_elements_text(r->'days') x(v) where v ~ '^[0-6]$');
    else return false; end if;
    if not wd=any(days) then return false; end if;
    idx:=elapsed/step*cardinality(days)+(select count(*) from unnest(days) n where n<wd)
        -(select count(*) from unnest(days) n where n<first_day);
  end if;
  return idx>=0 and idx<coalesce((r->>'count')::int,2147483647);
end $$;
revoke all on function days_private.friend_occurs(date,jsonb,date) from public,anon,authenticated;

create or replace function days_private.friend_completed() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  item public.task_items;
  instance text:='single';
  credit boolean:=true;
begin
  if new.completed_at is null or (tg_op='UPDATE' and old.completed_at is not null)
    or new.user_id is distinct from days_private.days_active_user() then return new; end if;
  if tg_table_name='task_occurrences' then
    if new.cancelled or (tg_op='UPDATE' and old.cancelled) then return new; end if;
    select * into item from public.task_items where user_id=new.user_id and id=new.id for update;
    if not found then return new; end if;
    instance:=to_char(new.original_date,'YYYY-MM-DD');
    if item.recurrence_rule is null then
      -- days_task_write copies an already completed single before converting
      -- it to a series. Reserve that identity without giving a second credit.
      if item.completed_at is null or item.due_date is distinct from new.original_date then return new; end if;
      credit:=false;
    elsif new.original_date>=item.cutoff or
      not days_private.friend_occurs(item.due_date,item.recurrence_rule,new.original_date) then
      return new;
    end if;
  end if;

  -- Serialize different tasks for one owner. Under READ COMMITTED the next
  -- statement sees the previous writer's committed credits before awarding.
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 92024));
  insert into public.friend_task_completions(user_id,task_id,instance_key,first_completed_at,credited)
    values(new.user_id,new.id,instance,now(),credit) on conflict do nothing;
  if found and credit then perform days_private.award_friends(new.user_id); end if;
  return new;
end $$;
revoke all on function days_private.friend_completed() from public,anon,authenticated;
drop trigger if exists days_friend_single on public.task_items;
create trigger days_friend_single after update of completed_at on public.task_items
  for each row execute function days_private.friend_completed();
drop trigger if exists days_friend_instance on public.task_occurrences;
create trigger days_friend_instance after insert or update of completed_at on public.task_occurrences
  for each row execute function days_private.friend_completed();

create or replace function days_private.friend_selection() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.character_id in ('phoenix','draco','ghosty') and not exists (
    select from public.friend_unlocks where user_id=new.id and character_id=new.character_id
  ) then raise exception 'Friend locked' using errcode='42501'; end if;
  return new;
end $$;
revoke all on function days_private.friend_selection() from public,anon,authenticated;
drop trigger if exists days_friend_allowed on public.profiles;
create trigger days_friend_allowed before insert or update of character_id on public.profiles
  for each row execute function days_private.friend_selection();

create or replace function public.days_friend_collection(p_owner uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('owner',p_owner,
    'count',(select count(*) from public.friend_task_completions where user_id=p_owner and credited),
    'awards',coalesce((select jsonb_agg(jsonb_build_object('id',character_id,'seen',announcement_seen_at is not null)
        order by unlock_threshold) from public.friend_unlocks where user_id=p_owner),'[]'::jsonb))
  where p_owner=days_private.days_active_user()
$$;

create or replace function public.days_friend_seen(p_owner uuid,p_character text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if p_owner is distinct from days_private.days_active_user() then return false; end if;
  update public.friend_unlocks set announcement_seen_at=coalesce(announcement_seen_at,now())
    where user_id=p_owner and character_id=p_character;
  return found;
end $$;
revoke all on function public.days_friend_collection(uuid),public.days_friend_seen(uuid,text) from public,anon;
grant execute on function public.days_friend_collection(uuid),public.days_friend_seen(uuid,text) to authenticated;
-- A delayed completion must not be replayed after the SDK switches users.
create or replace function public.days_friend_retry_task(p_owner uuid,p_id uuid,p_revision integer,
  p_op text,p_day date,p_data jsonb) returns integer
language plpgsql security invoker set search_path='' as $$
begin
  if p_owner is distinct from days_private.days_active_user() or p_revision<=0 or
     p_op not in ('save','override') or p_data->>'completed_at' is null
    then raise exception 'Invalid pending completion' using errcode='42501'; end if;
  return public.days_task_write(p_id,p_revision,p_op,p_day,p_data);
end $$;
revoke all on function public.days_friend_retry_task(uuid,uuid,integer,text,date,jsonb) from public,anon;
grant execute on function public.days_friend_retry_task(uuid,uuid,integer,text,date,jsonb) to authenticated;
commit;
