begin;
-- Extend the Phase 08 tables. Keep existing rules and cron unchanged.
alter table public.notification_preferences
 add column default_clock time not null default '09:00' check (default_clock < time '24:00'),
 add column repeating boolean not null default true;
alter table public.notification_devices add column last_test_at timestamptz;
commit;
