begin;

-- Existing profiles SELECT/UPDATE policies require an active session for this owner.
alter table public.profiles
  add column character_id text check (character_id in ('momo','dubu','bini','bam','pipi','peng','foxy','mung','bit')),
  add column character_custom_name text,
  add column character_enabled boolean not null default true,
  add column character_animation_enabled boolean not null default true,
  add column character_widget_enabled boolean not null default true,
  add column character_onboarding_completed boolean not null default false,
  add column character_revision integer not null default 0,
  add constraint character_name_valid check (
    character_custom_name is null or (
      character_id is not null
      and char_length(character_custom_name) between 1 and 12
      and character_custom_name !~ '(^[[:space:]]|[[:space:]]$|[[:cntrl:]])'
      and character_custom_name !~ U&'[\200B-\200F\2028-\202E\2060-\206F\FEFF]'
    )
  );

-- Clients can only change the preferences. The server owns the monotonic revision.
create function days_private.days_friend_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.character_revision := old.character_revision + 1;
  return new;
end $$;
revoke all on function days_private.days_friend_revision() from public;
create trigger days_friend_updated before update of
  character_id, character_custom_name, character_enabled, character_animation_enabled,
  character_widget_enabled, character_onboarding_completed on public.profiles
  for each row execute function days_private.days_friend_revision();
grant update(character_id, character_custom_name, character_enabled,
  character_animation_enabled, character_widget_enabled, character_onboarding_completed)
  on public.profiles to authenticated;
commit;
