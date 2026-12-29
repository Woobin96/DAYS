begin;
-- DAYS ROUTINE 0.2.1. Requires TOGETHER and Notification V2.
create table days_private.routines (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null,
 pair_id uuid references days_private.couples(id),
 title text not null check(length(btrim(title)) between 1 and 80),
 category text not null check(category in ('건강','운동','공부','업무','생활','마음 관리','자기계발','기타')),
 icon text not null check(length(icon) between 1 and 16),
 color text not null check(color in ('primary','blue','success','warning','error','purple','muted')),
 note text not null default '' check(length(note)<=2000),
 subscribers uuid[] not null default '{}',
 revision integer not null default 1,
 changed timestamptz not null default now(),
 archived_on date,
 foreign key(pair_id,owner_id) references days_private.members(couple_id,user_id)
);
create index routine_owner on days_private.routines(owner_id);
create index routine_pair on days_private.routines(pair_id) where pair_id is not null;
create table days_private.routine_periods (
 routine_id uuid references days_private.routines on delete cascade,
 effective date not null, start_day date not null, end_day date,
 days integer[] not null check(cardinality(days) between 1 and 7 and days <@ array[0,1,2,3,4,5,6]),
 goal integer not null check(goal between 1 and 999),
 slot text check(slot ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
 paused boolean not null default false,
 primary key(routine_id,effective),
 check(start_day between date '0001-01-01' and date '9999-12-31'),
 check(end_day between start_day and date '9999-12-31')
);
create table days_private.routine_logs (
 routine_id uuid references days_private.routines on delete cascade,
 user_id uuid not null, day date not null,
 amount int not null check(amount between 0 and 999), revision int not null default 1,
 changed timestamptz not null default now(),
 primary key(routine_id,user_id,day)
);
alter table days_private.routines enable row level security;
alter table days_private.routine_periods enable row level security;
alter table days_private.routine_logs enable row level security;
revoke all on days_private.routines,days_private.routine_periods,days_private.routine_logs from public,anon,authenticated;

-- Pair history is quarantined by the existing profile trigger. Remove only the deleted account's private records.
create function days_private.routine_profile_delete() returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from days_private.routines where owner_id=old.id and pair_id is null;
 return null;
end $$;
revoke all on function days_private.routine_profile_delete() from public,anon,authenticated;
create trigger routine_profile_delete after delete on public.profiles for each row execute function days_private.routine_profile_delete();

create function public.days_routine(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=days_private.days_active_user(); c uuid:=(p->>'pair_id')::uuid;
 today date:=(now() at time zone 'Asia/Seoul')::date;
 rid uuid:=(p->>'id')::uuid; r days_private.routines; rule days_private.routine_periods;
 e date; d date; qty integer; expected integer; changed_id uuid;
begin
 if u is null or (p->>'account')::uuid is distinct from u or p ? 'user_id' then
   raise exception 'session' using errcode='42501';
 end if;
 if action='read' then
   return coalesce((select jsonb_agg((to_jsonb(a)-'subscribers')||jsonb_build_object(
     'remind',u=any(a.subscribers),
     'periods',(select jsonb_agg(to_jsonb(s)-'routine_id' order by effective desc) from days_private.routine_periods s where s.routine_id=a.id),
     'logs',coalesce((select jsonb_agg(jsonb_build_object('day',l.day,'mine',l.user_id=u,'amount',l.amount,'revision',l.revision)) from days_private.routine_logs l where l.routine_id=a.id),'[]'::jsonb)
   ) order by a.title,a.id) from days_private.routines a
   where (a.pair_id is null and a.owner_id=u) or a.pair_id::text=substring(days_private.current_pair() from 5)), '[]'::jsonb);
 end if;
 if c is not null then
   perform 1 from days_private.couples a join days_private.members m on m.couple_id=a.id
     where a.id=c and a.ended_at is null and m.user_id=u and m.left_at is null for share of a;
   if not found then raise exception 'membership' using errcode='42501'; end if;
 end if;
 if action='create' then
   insert into days_private.routines(owner_id,pair_id,title,category,icon,color,note)
   values(u,c,btrim(p->>'title'),p->>'category',p->>'icon',p->>'color',coalesce(p->>'note','')) returning * into r;
   rid:=r.id;
 else
   select * into r from days_private.routines where id=rid and pair_id is not distinct from c
     and (c is not null or owner_id=u) for update;
   if not found or (action not in ('mark','subscribe') and r.owner_id<>u) then
     raise exception 'owner' using errcode='42501';
   end if;
   if r.revision is distinct from (p->>'revision')::int then raise exception 'stale' using errcode='P0002'; end if;
   if r.archived_on is not null and action not in ('delete','restore') then raise exception 'archived'; end if;
 end if;

 if action='mark' then
   d:=(p->>'day')::date; qty:=(p->>'amount')::integer; expected:=(p->>'expected')::integer;
   select * into rule from days_private.routine_periods where routine_id=rid and effective<=d order by effective desc limit 1;
   if not found or (d=today and (select paused from days_private.routine_periods where routine_id=rid order by effective desc limit 1)) or d>today or rule.paused or d<rule.start_day or d>coalesce(rule.end_day,d)
     or not (extract(dow from d)::int=any(rule.days)) or qty is null or qty not between 0 and rule.goal then
     raise exception 'not scheduled or out of range'; end if;
   if expected=0 then
     insert into days_private.routine_logs(routine_id,user_id,day,amount) values(rid,u,d,qty)
       on conflict do nothing returning routine_id into changed_id;
   else
     update days_private.routine_logs set amount=qty,revision=revision+1,changed=now()
       where routine_id=rid and user_id=u and day=d and revision=expected returning routine_id into changed_id;
   end if;
   if changed_id is null then raise exception 'stale' using errcode='P0002'; end if;
 elsif action='delete' and p->>'confirm'='delete-history' then
   delete from days_private.routines where id=rid;
 elsif action in ('create','edit') then
   -- Today's goal remains stable once either member has a log. Never rewrite earlier periods.
   e:=case when action='create' then least(today,(p->>'start_day')::date)
     when exists(select from days_private.routine_logs where routine_id=rid and day=today) then today+1 else today end;
   select * into rule from days_private.routine_periods where routine_id=rid order by effective desc limit 1;
   insert into days_private.routine_periods(routine_id,effective,start_day,end_day,days,goal,slot,paused)
   values(rid,e,(p->>'start_day')::date,(p->>'end_day')::date,
     array(select distinct x::int from jsonb_array_elements_text(p->'days') x order by 1),
     (p->>'goal')::int,p->>'slot',coalesce(rule.paused,false))
   on conflict(routine_id,effective) do update set start_day=excluded.start_day,end_day=excluded.end_day,
     days=excluded.days,goal=excluded.goal,slot=excluded.slot;
   update days_private.routines set title=btrim(p->>'title'),category=p->>'category',icon=p->>'icon',color=p->>'color',
     note=coalesce(p->>'note',''),revision=revision+case when action='edit' then 1 else 0 end,changed=now(),
     subscribers=case when (p->>'remind')::boolean then array_append(array_remove(subscribers,u),u) else array_remove(subscribers,u) end where id=rid;
 elsif action='subscribe' then
   update days_private.routines set subscribers=case when (p->>'remind')::boolean then array_append(array_remove(subscribers,u),u)
     else array_remove(subscribers,u) end,revision=revision+1,changed=now() where id=rid;
 elsif action in ('pause','resume','archive','restore') then
   select * into strict rule from days_private.routine_periods where routine_id=rid and effective<=today order by effective desc limit 1;
   if (action='restore') is distinct from (r.archived_on is not null) then raise exception 'archive state';end if;
   -- Exclude inactive dates from streaks. Keep already achieved days visible.
   e:=case when action in ('pause','archive') and exists(select from days_private.routine_logs where routine_id=rid and day=today and amount>=rule.goal group by routine_id having count(*)=case when c is null then 1 else 2 end)
     then today+1 else today end;
   insert into days_private.routine_periods(routine_id,effective,start_day,end_day,days,goal,slot,paused)
     values(rid,e,rule.start_day,rule.end_day,rule.days,rule.goal,rule.slot,action in ('pause','archive'))
     on conflict(routine_id,effective) do update set paused=excluded.paused;
   update days_private.routine_periods set paused=action in ('pause','archive') where routine_id=rid and effective>e;
   update days_private.routines set archived_on=case when action='archive' then today end,changed=now(),revision=revision+1 where id=rid;
 else raise exception 'unknown action';
 end if;
 if c is null then
   insert into public.together_signal(user_id) values(u) on conflict(user_id) do update set tick=public.together_signal.tick+1;
 else perform days_private.ping(c);
 end if;
 return to_jsonb(rid);
end $$;
revoke all on function public.days_routine(text,jsonb) from public,anon;
grant execute on function public.days_routine(text,jsonb) to authenticated;

-- Reuse the existing server Task delivery preference and history/job constraints.
create function public.days_routine_sources(owner_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 with anchor as (select (now() at time zone 'Asia/Seoul')::date as today),
 candidates as (
 select a.*, s.slot, s.goal, d.day, pref.default_clock, greatest(a.changed, m.changed) as active_since
 from days_private.routines a
 join public.notification_preferences pref on pref.user_id=$1 and pref.enabled and pref.task and pref.repeating
 left join days_private.members m on m.couple_id=a.pair_id and m.user_id=$1 and m.left_at is null
 left join days_private.couples c on c.id=m.couple_id and c.ended_at is null
 cross join anchor cross join lateral (values(today),(today-1)) d(day)
 cross join lateral (select * from days_private.routine_periods where routine_id=a.id and effective<=d.day order by effective desc limit 1) s
 where a.archived_on is null and $1=any(a.subscribers)
 and ((a.pair_id is null and a.owner_id=$1) or (c.id is not null and m.notifications))
 and not s.paused and not (select paused from days_private.routine_periods where routine_id=a.id order by effective desc limit 1)
 and d.day>=s.start_day and (s.end_day is null or d.day<=s.end_day)
 and extract(dow from d.day)::int=any(s.days)
 and not exists(select from days_private.routine_logs l where l.routine_id=a.id and l.user_id=$1 and l.day=d.day and l.amount>=s.goal)
 )
 select coalesce(jsonb_agg(jsonb_build_object('kind','task','source','routine:'||id::text||':'||day::text,
   'calendar_id',coalesce('our:'||pair_id::text,'routine'),'clock',left(default_clock::text,5),'offsets',array[0],
   'changed',active_since,'item',jsonb_build_object('title',title,'due_date',day,'due_time',coalesce(slot,left(default_clock::text,5)),
   'timezone','Asia/Seoul','together','루틴을 실천할 시간이에요.'))),'[]'::jsonb) from candidates;
$$;
revoke all on function public.days_routine_sources(uuid) from public,anon,authenticated;
grant execute on function public.days_routine_sources(uuid) to service_role;
commit;
