begin;
lock table public.profiles in share row exclusive mode;
create table if not exists public.friend_basic_unlocks (
 user_id uuid references public.profiles(id) on delete cascade,
 character_id text check(character_id in ('momo','dubu','bini','bam','pipi','peng','foxy','mung','bit')),
 unlocked_at timestamptz not null default now(),
 unlock_source text not null check(unlock_source in ('INITIAL','LEGACY','ATTENDANCE')),
 attendance_milestone integer check(attendance_milestone in (7,14,21,28,35,42,49,56)),
 announcement_seen_at timestamptz,
 primary key(user_id,character_id), unique(user_id,attendance_milestone),
 check((unlock_source='ATTENDANCE')=(attendance_milestone is not null))
);
create unique index if not exists friend_starter on public.friend_basic_unlocks(user_id) where attendance_milestone is null;
create table if not exists public.friend_attendance (
 user_id uuid references public.profiles(id) on delete cascade,
 attendance_date date, checked_in_at timestamptz not null default now(),
 attendance_timezone text not null default 'Asia/Seoul' check(attendance_timezone='Asia/Seoul'),
 primary key(user_id,attendance_date)
);
create table if not exists public.friend_admin_entitlements (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 enabled boolean not null default false, granted_at timestamptz not null default now(), revoked_at timestamptz
);
alter table public.friend_basic_unlocks enable row level security;
alter table public.friend_attendance enable row level security;
alter table public.friend_admin_entitlements enable row level security;
revoke all on public.friend_basic_unlocks,public.friend_attendance,public.friend_admin_entitlements from public,anon,authenticated;
grant select on public.friend_basic_unlocks,public.friend_attendance to authenticated;
drop policy if exists own_basic on public.friend_basic_unlocks;
create policy own_basic on public.friend_basic_unlocks for select to authenticated using(user_id=days_private.days_active_user());
drop policy if exists own_attendance on public.friend_attendance;
create policy own_attendance on public.friend_attendance for select to authenticated using(user_id=days_private.days_active_user());

insert into public.friend_basic_unlocks(user_id,character_id,unlock_source,announcement_seen_at)
select id,character_id,'LEGACY',now() from public.profiles p
where character_id in ('momo','dubu','bini','bam','pipi','peng','foxy','mung','bit')
and not exists(select from public.friend_admin_entitlements where user_id=p.id and enabled)
on conflict do nothing;

create or replace function days_private.friend_owned(u uuid,c text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from public.friend_basic_unlocks where user_id=u and character_id=c)
 or exists(select from public.friend_unlocks where user_id=u and character_id=c)
$$;
create or replace function days_private.friend_selection() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.character_id is not null and not days_private.friend_owned(new.id,new.character_id)
 and not exists(select from public.friend_admin_entitlements where user_id=new.id and enabled)
 then raise exception 'Friend locked' using errcode='42501'; end if;
 if tg_op='UPDATE' and old.character_onboarding_completed then new.character_onboarding_completed:=true; end if;
 return new;
end $$;
drop trigger if exists days_friend_allowed on public.profiles;
create trigger days_friend_allowed before insert or update of character_id,character_onboarding_completed on public.profiles
 for each row execute function days_private.friend_selection();

create or replace function days_private.friend_revoke() returns trigger
language plpgsql security definer set search_path='' as $$
declare current_id text;
begin
 if tg_op='UPDATE' and new.enabled then return new; end if;
 select character_id into current_id from public.profiles where id=old.user_id for update;
 if current_id is not null and not days_private.friend_owned(old.user_id,current_id) then
 update public.profiles set character_id=coalesce(
 (select character_id from public.friend_basic_unlocks where user_id=old.user_id order by attendance_milestone nulls first limit 1),
 (select character_id from public.friend_unlocks where user_id=old.user_id order by unlock_threshold limit 1)),
 character_custom_name=null where id=old.user_id;
 end if;
 return old;
end $$;
drop trigger if exists friend_admin_removed on public.friend_admin_entitlements;
create trigger friend_admin_removed after update of enabled or delete on public.friend_admin_entitlements
for each row execute function days_private.friend_revoke();

-- One row is both the permanent entitlement and its milestone receipt.
create or replace function days_private.friend_settle(u uuid) returns void
language plpgsql security definer set search_path='' as $$
declare step integer; total integer;
begin
 if not exists(select from public.friend_basic_unlocks where user_id=u and attendance_milestone is null) then return; end if;
 select count(*) into total from public.friend_attendance where user_id=u;
 for step in 1..least(8,total/7) loop
 if not exists(select from public.friend_basic_unlocks where user_id=u and attendance_milestone=step*7) then
 insert into public.friend_basic_unlocks(user_id,character_id,unlock_source,attendance_milestone)
 select u,c,'ATTENDANCE',step*7 from unnest(array['momo','dubu','bini','bam','pipi','peng','foxy','mung','bit']) t(c)
 where not exists(select from public.friend_basic_unlocks where user_id=u and character_id=c)
 order by random() limit 1;
 end if;
 end loop;
end $$;

create or replace function public.days_friend_attend(p_owner uuid,p_first text default null,p_keep boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=days_private.days_active_user(); d date:=(statement_timestamp() at time zone 'Asia/Seoul')::date; admin boolean;
begin
 if u is null or u is distinct from p_owner then raise exception 'Session required' using errcode='42501'; end if;
 perform from public.profiles where id=u for update;
 if not found then raise exception 'Missing profile'; end if;
 select exists(select from public.friend_admin_entitlements where user_id=u and enabled) into admin;
 if p_first is not null then
 if admin or p_first not in ('momo','dubu','bini','bam','pipi','peng','foxy','mung','bit') then raise exception 'Invalid starter'; end if;
 insert into public.friend_basic_unlocks(user_id,character_id,unlock_source,announcement_seen_at)
 values(u,p_first,'INITIAL',now()) on conflict do nothing;
 if found then
 update public.profiles set character_id=p_first,character_enabled=true,
 character_custom_name=case when p_keep then character_custom_name end,character_onboarding_completed=true where id=u;
 elsif not exists(select from public.friend_basic_unlocks where user_id=u and character_id=p_first and unlock_source='INITIAL')
 then raise exception 'Starter already chosen' using errcode='42501'; end if;
 else
 insert into public.friend_attendance(user_id,attendance_date) values(u,d) on conflict do nothing;
 end if;
 perform days_private.friend_settle(u);
 return public.days_friend_collection(u) || jsonb_build_object('admin',admin,'date',d,
 'refreshMs',ceil(1000*extract(epoch from (((d+1)::timestamp at time zone 'Asia/Seoul')-statement_timestamp()))),
 'days',(select count(*) from public.friend_attendance where user_id=u),
 'basic',coalesce((select jsonb_agg(jsonb_build_object('id',character_id,'source',unlock_source,
 'step',attendance_milestone,'seen',announcement_seen_at is not null) order by attendance_milestone nulls first)
 from public.friend_basic_unlocks where user_id=u),'[]'::jsonb));
end $$;
create or replace function public.days_friend_seen(p_owner uuid,p_character text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_owner is null or p_owner is distinct from days_private.days_active_user() then return false; end if;
 update public.friend_basic_unlocks set announcement_seen_at=coalesce(announcement_seen_at,now())
 where user_id=p_owner and character_id=p_character;
 if found then return true; end if;
 update public.friend_unlocks set announcement_seen_at=coalesce(announcement_seen_at,now())
 where user_id=p_owner and character_id=p_character;
 return found;
end $$;
revoke all on function days_private.friend_owned(uuid,text),days_private.friend_revoke(),days_private.friend_selection(),days_private.friend_settle(uuid),public.days_friend_attend(uuid,text,boolean),public.days_friend_seen(uuid,text) from public,anon,authenticated;
grant execute on function public.days_friend_attend(uuid,text,boolean),public.days_friend_seen(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
