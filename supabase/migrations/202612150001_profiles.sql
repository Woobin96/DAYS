begin;

create schema if not exists days_private;
revoke all on schema days_private from public;
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null check (char_length(btrim(nickname)) between 1 and 50),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
grant select, update(nickname, avatar_url) on public.profiles to authenticated;

-- Check the live session as well as the signed subject, including after logout.
create function days_private.days_active_user() returns uuid
language sql stable security definer set search_path = '' as $$
  select user_id from auth.sessions
  where id = (auth.jwt()->>'session_id')::uuid and user_id = auth.uid()
    and (not_after is null or not_after > now())
$$;
revoke all on function days_private.days_active_user() from public;
grant usage on schema days_private to authenticated;
grant execute on function days_private.days_active_user() to authenticated;
create policy own_profile_read on public.profiles for select to authenticated
  using (id = (select days_private.days_active_user()));
create policy own_profile_update on public.profiles for update to authenticated
  using (id = (select days_private.days_active_user()))
  with check (id = (select days_private.days_active_user()));

create function days_private.days_create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, nickname, avatar_url)
  values (new.id, left(coalesce(nullif(btrim(new.raw_user_meta_data->>'nickname'),''),
    nullif(btrim(new.raw_user_meta_data->>'full_name'),''),'데이즈 사용자'),50),
    new.raw_user_meta_data->>'avatar_url')
  on conflict (id) do nothing;
  return new;
end
$$;
revoke all on function days_private.days_create_profile() from public;
create trigger days_profile_created after insert on auth.users
  for each row execute function days_private.days_create_profile();

insert into public.profiles(id, nickname, avatar_url)
select id, left(coalesce(nullif(btrim(raw_user_meta_data->>'nickname'),''),
  nullif(btrim(raw_user_meta_data->>'full_name'),''),'데이즈 사용자'),50),
  raw_user_meta_data->>'avatar_url' from auth.users
on conflict (id) do nothing;

create function days_private.days_touch_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end
$$;
create trigger days_profile_updated before update on public.profiles
  for each row execute function days_private.days_touch_profile();
commit;
