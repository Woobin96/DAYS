begin;

alter table public.notification_preferences
  add column show_friend boolean not null default true;

-- check_pref advances changed, which plan() uses as a delivery cutoff.
-- This BEFORE trigger runs after check_pref in name order. Preserve that
-- cutoff only for display-only writes, including duplicate upserts.
create function days_private.preserve_friend_notice_cutoff()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (to_jsonb(new) - 'changed' - 'show_friend') =
     (to_jsonb(old) - 'changed' - 'show_friend') then
    new.changed := old.changed;
  end if;
  return new;
end $$;
revoke all on function days_private.preserve_friend_notice_cutoff() from public;
create trigger preserve_friend_notice_cutoff
  before update of show_friend on public.notification_preferences
  for each row execute function days_private.preserve_friend_notice_cutoff();

commit;
