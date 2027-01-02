begin;
-- Only newly created preferences inherit 06:00. Never overwrite a saved clock or rule.
alter table public.notification_preferences alter column default_clock set default '06:00';

-- Recheck ownership on the server even if a profile predates the selection trigger.
create function public.days_notice_friend(owner_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',id,'character_enabled',character_enabled,
   'character_id',case when days_private.friend_owned(id,character_id)
     or exists(select from public.friend_admin_entitlements a where a.user_id=p.id and a.enabled)
     then character_id end)
 from public.profiles p where id=owner_id
$$;
revoke all on function public.days_notice_friend(uuid) from public,anon,authenticated;
grant execute on function public.days_notice_friend(uuid) to service_role;

-- Anchor edits inside the dispatch lookback must not trigger retroactive delivery.
alter table days_private.couples add column notice_changed timestamptz;
alter table days_private.entries add column notice_changed timestamptz;
create function days_private.mark_notice_change() returns trigger
language plpgsql set search_path='' as $$
begin
 new.notice_changed := clock_timestamp();
 return new;
end $$;
revoke all on function days_private.mark_notice_change() from public;
create trigger notice_since before update of since on days_private.couples
 for each row when (old.since is distinct from new.since)
 execute function days_private.mark_notice_change();
create trigger notice_day before update of day on days_private.entries
 for each row when (old.day is distinct from new.day)
 execute function days_private.mark_notice_change();

-- A missing override inherits live defaults. An explicit empty array stays disabled.
create or replace function public.days_notice_sources(owner_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if owner_id is null or (current_setting('role') <> 'service_role' and owner_id is distinct from days_private.days_active_user()) then raise exception 'owner'; end if;
 return (
 with p as (select * from public.notification_preferences where user_id=owner_id and enabled),
 sources(kind,source,calendar_id,item,lead,modified) as (
 select 'calendar',e.id::text,'',to_jsonb(e)||jsonb_build_object('category_name',(select name from public.event_categories where user_id=owner_id and id=e.category_id),'exceptions',coalesce((select jsonb_agg(x) from public.events x where x.user_id=owner_id and x.parent_id=e.id),'[]')),coalesce(e.reminder_minutes,case when e.all_day then 0 else p.timed_minutes end),e.updated_at
 from public.events e,p where p.calendar and e.user_id=owner_id and e.parent_id is null
 union all
 select 'dday',d.id::text,'',to_jsonb(d),0,d.updated_at from public.dday_items d,p where p.dday and d.user_id=owner_id
 union all
 select 'task',t.id::text,'',to_jsonb(t)||jsonb_build_object('exceptions',coalesce((select jsonb_agg(x) from public.task_occurrences x where x.user_id=owner_id and x.id=t.id),'[]')),coalesce(t.reminder_minutes,0),t.updated_at from public.task_items t,p where p.task and t.user_id=owner_id and t.due_date is not null
 union all
 select 'google',g.event_id,g.calendar_id,g.payload||jsonb_build_object('category_name',c.name),case when g.payload->'start'->>'date' is null then p.timed_minutes else 0 end,null::timestamptz
 from public.google_calendar_events g join public.google_calendars c using(user_id,connection_id,calendar_id) cross join p
 where p.calendar and p.google and g.user_id=owner_id and c.selected
 and not exists(select from public.google_dday_links l where l.user_id=g.user_id and l.connection_id=g.connection_id and l.calendar_id=g.calendar_id and l.event_id in (g.event_id,g.payload->>'recurringEventId'))
 and not exists(select from public.google_calendar_event_links l where l.user_id=g.user_id and l.connection_id=g.connection_id and l.calendar_id=g.calendar_id and l.event_id in (g.event_id,g.payload->>'recurringEventId'))
 )
 select coalesce(jsonb_agg(jsonb_build_object(
 'kind',s.kind,'source',s.source,'calendar_id',s.calendar_id,'item',s.item,
 'offsets',coalesce(r.offsets,array[s.lead]),'clock',coalesce(r.clock,p.default_clock),
 'custom_day',r.custom_day,'annual',coalesce(r.annual,false),
 'changed',greatest(s.modified,coalesce(r.changed,p.defaults_since))
 )), '[]'::jsonb)
 from sources s cross join p left join public.notification_rules r
 on r.user_id=owner_id and r.kind=s.kind and r.source=s.source and r.calendar_id=s.calendar_id
 );
end $$;

-- Server-only projection. Existing Cron, user preferences, device claims and job keys remain authoritative.
create or replace function public.days_together_sources(owner_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m days_private.members; pref public.notification_preferences; rel days_private.couples;
begin
 select * into m from days_private.members where user_id=owner_id and left_at is null and notifications;
 if not found then return '[]';end if;
 select * into pref from public.notification_preferences where user_id=owner_id and enabled;
 if not found then return '[]';end if;
 select * into strict rel from days_private.couples where id=m.couple_id and ended_at is null;
 return (
 with dates as (
  select 'since' as key,rel.since target,'우리 기념일' title,coalesce(rel.notice_changed,rel.created_at) modified
  union all
  select id::text,day,title,coalesce(notice_changed,created_at) from days_private.entries
  where couple_id=m.couple_id and kind='anniversary'
 ), sources as (
 select 'calendar' as k,e.id::text as src,case when e.all_day then 0 else pref.timed_minutes end as mins,e.updated_at as changed,
 to_jsonb(e)||jsonb_build_object('exceptions',coalesce((select jsonb_agg(x) from days_private.shared_events x where x.parent_id=e.id),'[]')) as item
 from days_private.shared_events e where e.calendar_id=m.couple_id and e.parent_id is null
 union all select 'dday',key,0,modified,jsonb_build_object(
   'title',title,'target_date',target,'together','우리 기념일','category','기념일',
   'calculation_type','inclusive','leap_day_policy','feb28') from dates where pref.dday
 union all select case when label='공유 할 일 완료' then 'task' else 'calendar' end,a.id::text,0,a.created_at,
 jsonb_build_object('title',label,'instant',a.created_at,'together','OUR DAYS')
 from days_private.activity a where a.couple_id=m.couple_id and a.actor<>owner_id and a.created_at>=now()-interval '10 minutes'
 )
 select coalesce(jsonb_agg(jsonb_build_object('kind',k,'source',src,'calendar_id','our:'||m.couple_id::text,
 'clock',left(pref.default_clock::text,5),'offsets',array[mins],'changed',greatest(s.changed,m.changed),'item',item)),'[]') from sources s);
end $$;
revoke all on function public.days_together_sources(uuid) from public,anon,authenticated;
grant execute on function public.days_together_sources(uuid) to service_role;
commit;
