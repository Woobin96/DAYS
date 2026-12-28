begin;
alter table public.notification_preferences
  add column google boolean not null default true,
  add column timed_minutes integer not null default 10 check(timed_minutes between 0 and 10080),
  add column defaults_since timestamptz not null default now();

-- A missing override inherits live defaults. An explicit empty array stays disabled.
create or replace function public.days_notice_sources(owner_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if owner_id is null or (current_setting('role') <> 'service_role' and owner_id is distinct from days_private.days_active_user()) then raise exception 'owner'; end if;
 return (
 with p as (select * from public.notification_preferences where user_id=owner_id and enabled),
 sources(kind,source,calendar_id,item,lead,modified) as (
 select 'calendar',e.id::text,'',to_jsonb(e)||jsonb_build_object('exceptions',coalesce((select jsonb_agg(x) from public.events x where x.user_id=owner_id and x.parent_id=e.id),'[]')),coalesce(e.reminder_minutes,case when e.all_day then 0 else p.timed_minutes end),e.updated_at
 from public.events e,p where p.calendar and e.user_id=owner_id and e.parent_id is null
 union all
 select 'dday',d.id::text,'',to_jsonb(d),0,d.updated_at from public.dday_items d,p where p.dday and d.user_id=owner_id
 union all
 select 'task',t.id::text,'',to_jsonb(t)||jsonb_build_object('exceptions',coalesce((select jsonb_agg(x) from public.task_occurrences x where x.user_id=owner_id and x.id=t.id),'[]')),coalesce(t.reminder_minutes,0),t.updated_at from public.task_items t,p where p.task and t.user_id=owner_id and t.due_date is not null
 union all
 select 'google',g.event_id,g.calendar_id,g.payload,case when g.payload->'start'->>'date' is null then p.timed_minutes else 0 end,null::timestamptz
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
commit;
