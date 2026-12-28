begin;
-- Private tables are deny-by-default. Only the session-checked RPCs expose a projection.
create table days_private.couples(
 id uuid primary key default gen_random_uuid(), nickname text not null default '우리' check(length(btrim(nickname)) between 1 and 40),
 since date not null default (now() at time zone 'Asia/Seoul')::date,
 show_dates boolean not null default false, revision int not null default 1,
 created_at timestamptz not null default now(), ended_at timestamptz
);
create table days_private.members(
 user_id uuid not null, couple_id uuid not null references days_private.couples,
 slot smallint not null check(slot in (1,2)), notifications boolean not null default true,
 changed timestamptz not null default now(), left_at timestamptz,
 primary key(couple_id,user_id), unique(couple_id,slot)
);
create unique index together_one_active on days_private.members(user_id) where left_at is null;
create table days_private.invites(
 sender uuid primary key, digest bytea not null unique, expires timestamptz not null
);
create table days_private.invite_checks(
 actor uuid primary key, window_start timestamptz not null default now(), tries int not null default 0, reviewed bytea
);
create table days_private.entries(
 id uuid primary key default gen_random_uuid(), couple_id uuid not null references days_private.couples,
 kind text not null check(kind in ('anniversary','todo','bucket','diary')),
 title text not null check(length(btrim(title)) between 1 and 200), note text check(length(note)<=10000),
 day date, assignee uuid, completed_by uuid, completed_at timestamptz,
 photo text, author uuid not null, revision int not null default 1, created_at timestamptz not null default now(),
 check(kind in ('todo','bucket') or day is not null),check(kind='diary' or photo is null),
 foreign key(couple_id,assignee) references days_private.members(couple_id,user_id)
);
create index together_entries on days_private.entries(couple_id,day);
-- Reuse the existing event shape, validation and exclusive dates, never user calendars.
create table days_private.shared_events(
 like public.events including defaults including constraints,
 primary key(id),unique(calendar_id,id),unique(parent_id,original_day),
 editor uuid not null,foreign key(calendar_id) references days_private.couples,
 foreign key(calendar_id,parent_id) references days_private.shared_events(calendar_id,id) on delete cascade
);
create table days_private.activity(
 id uuid primary key default gen_random_uuid(), couple_id uuid not null references days_private.couples,
 actor uuid not null, label text not null, created_at timestamptz not null default now()
);
create index together_activity on days_private.activity(couple_id,created_at);
do $$ declare t text; begin
 foreach t in array array['couples','members','invites','invite_checks','entries','shared_events','activity'] loop
 execute format('alter table days_private.%I enable row level security',t);
 execute format('revoke all on days_private.%I from public,anon,authenticated',t);
 end loop;
end $$;
-- No shared payload, codes or membership identifiers are published.
create table public.together_signal(user_id uuid primary key, tick bigint not null default 1);
alter table public.together_signal enable row level security;
revoke all on public.together_signal from public,anon,authenticated;
grant select on public.together_signal to authenticated;
create policy together_signal_read on public.together_signal for select to authenticated using(user_id=days_private.days_active_user());
do $$ begin
 if exists(select from pg_publication where pubname='supabase_realtime' and not puballtables) then
 alter publication supabase_realtime add table public.together_signal;
 end if;
end $$;
create function days_private.ping(c uuid) returns void language sql set search_path='' as $$
 insert into public.together_signal(user_id) select user_id from days_private.members where couple_id=c order by user_id
 on conflict(user_id) do update set tick=public.together_signal.tick+1
$$;
create function days_private.archive_pair(c uuid) returns void language plpgsql set search_path='' as $$
begin
 update days_private.couples set ended_at=now() where id=c and ended_at is null;
 update days_private.members set left_at=now() where couple_id=c and left_at is null;
 perform days_private.ping(c);
end $$;
create function days_private.profile_signal() returns trigger language plpgsql security definer set search_path='' as $$
declare c uuid;
begin
 select couple_id into c from days_private.members where user_id=old.id and left_at is null;
 if tg_op='DELETE' then
 delete from days_private.invites where sender=old.id;
 if c is not null then perform days_private.archive_pair(c); end if;
 elsif c is not null and (old.nickname,old.character_id) is distinct from (new.nickname,new.character_id) then perform days_private.ping(c);
 end if;
 return null;
end $$;
create trigger together_profile after update of nickname,character_id or delete on public.profiles for each row execute function days_private.profile_signal();
revoke all on function days_private.ping(uuid),days_private.archive_pair(uuid),days_private.profile_signal() from public,anon,authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('days-diary','days-diary',false,5242880,array['image/jpeg']);
create function days_private.diary_access(path text, writing boolean) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from days_private.members m where m.user_id=days_private.days_active_user() and m.left_at is null
 and split_part(path,'/',1)=m.couple_id::text and case when writing then
 split_part(path,'/',2)=m.user_id::text and split_part(path,'/',3) ~ '^[0-9a-f-]{36}[.]jpg$' and array_length(string_to_array(path,'/'),1)=3
 else exists(select from days_private.entries e where e.couple_id=m.couple_id and e.photo=path) end)
$$;
revoke all on function days_private.diary_access(text,boolean) from public,anon;
grant execute on function days_private.diary_access(text,boolean) to authenticated;
create policy diary_upload on storage.objects for insert to authenticated with check(bucket_id='days-diary' and days_private.diary_access(name,true));
create policy diary_read on storage.objects for select to authenticated using(bucket_id='days-diary' and days_private.diary_access(name,false));

create function days_private.write_shared(c uuid,u uuid,p jsonb) returns text language plpgsql set search_path='' as $$
declare
 k uuid:=(p->>'id')::uuid; rev int:=(p->>'revision')::int; sc text:=p->>'scope'; d date:=(p->>'day')::date;
 transfer text:=coalesce(p->>'transfer',''); v jsonb:=nullif(p->'value','null'::jsonb);
 x public.events; oldrow days_private.shared_events; parent uuid; owner_id uuid:=u;
begin
 if sc is null or sc not in ('one','all','future') or rev is null or rev<0 or k is null then raise exception 'invalid'; end if;
 if transfer<>'' and (sc<>'all' or v is null or rev=0) then raise exception 'scope'; end if;
 if transfer='share' then
 perform 1 from public.events where id=k and user_id=u and parent_id is null and source_type='personal' and revision=rev and cutoff is null for update;
 if not found or exists(select from public.events where parent_id=k) or exists(select from public.google_calendar_event_links where user_id=u and local_id=k) then raise exception 'conflict or split' using errcode='P0002';end if;
 perform public.days_write_event(k,rev,'all',d,null);
 k:=gen_random_uuid();rev:=0;
 end if;
 if rev>0 then
 select * into oldrow from days_private.shared_events where calendar_id=c and id=k and parent_id is null for update;
 if not found or oldrow.revision<>rev then raise exception 'conflict' using errcode='P0002'; end if;
 owner_id:=oldrow.user_id;
 if transfer='private' then
 if owner_id<>u or oldrow.cutoff is not null or exists(select from days_private.shared_events where parent_id=k) then raise exception 'creator or split';end if;
 perform public.days_write_event(gen_random_uuid(),0,'all',d,v||'{"category_id":"personal"}'::jsonb);
 v:=null;
 end if;
 if sc='all' and v is null then
 delete from days_private.shared_events where id=k and calendar_id=c;
 return '커플 일정 삭제';
 end if;
 if sc<>'all' then
 if d is null or oldrow.recurrence_rule is null then raise exception 'scope';end if;
 parent:=k;
 update days_private.shared_events set revision=revision+1,editor=u,updated_at=now(),cutoff=case when sc='future' then d else cutoff end where id=k;
 delete from days_private.shared_events where parent_id=k and (original_day=d or (sc='future' and original_day>d));
 if sc='future' and v is null then return '커플 일정 삭제';end if;
 k:=gen_random_uuid();
 end if;
 elsif sc<>'all' or v is null then raise exception 'invalid';
 else k:=gen_random_uuid();
 end if;
 x:=jsonb_populate_record(null::public.events,coalesce(v,to_jsonb(oldrow)));
 if not exists(select from pg_timezone_names where name=x.timezone) or length(x.description)>10000 or length(x.location)>1000 then raise exception 'invalid';end if;
 -- Bound untrusted shared ranges and check the end rule before projecting into either calendar.
 if (x.all_day and (x.start_date<date '0002-01-01' or x.end_date>date '9998-12-31' or (x.recurrence_rule is not null and x.end_date-x.start_date>3660)))
 or (not x.all_day and (not isfinite(x.start_at) or not isfinite(x.end_at) or x.start_at<timestamptz '0002-01-01 00:00Z' or x.end_at>timestamptz '9998-12-31 00:00Z' or (x.recurrence_rule is not null and x.end_at-x.start_at>interval '3660 days'))) then raise exception 'invalid dates';end if;
 if x.recurrence_rule like '%;UNTIL=%' then
 perform split_part(x.recurrence_rule,';UNTIL=',2)::timestamp;
 end if;
 if rev>0 and sc='all' then
 delete from days_private.shared_events where parent_id=k;
 update days_private.shared_events set revision=revision+1,editor=u,updated_at=now(),title=x.title,description=x.description,location=x.location,all_day=x.all_day,
 start_date=x.start_date,end_date=x.end_date,start_at=x.start_at,end_at=x.end_at,timezone=x.timezone,recurrence_rule=x.recurrence_rule where id=k and calendar_id=c;
 else
 insert into days_private.shared_events(id,calendar_id,user_id,editor,title,description,location,all_day,start_date,end_date,start_at,end_at,timezone,recurrence_rule,parent_id,original_day,cancelled)
 values(k,c,owner_id,u,x.title,x.description,x.location,x.all_day,x.start_date,x.end_date,x.start_at,x.end_at,x.timezone,case when sc<>'one' then x.recurrence_rule end,
 case when sc='one' then parent end,case when sc='one' then d end,v is null);
 end if;
 return case when rev=0 then '커플 일정 등록' when v is null then '커플 일정 삭제' else '커플 일정 수정' end;
end $$;
revoke all on function days_private.write_shared(uuid,uuid,jsonb) from public,anon,authenticated;
create function public.days_together(action text,p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=days_private.days_active_user(); c uuid; other_id uuid; token text; h bytea; attempts int;
 rel days_private.couples; entry days_private.entries; label text; photo_path text;
begin
 if u is null or u is distinct from (p->>'account')::uuid then raise exception 'auth' using errcode='42501'; end if;
 if action in ('issue','revoke','accept') then
 -- Pair changes serialize only creation/revocation, never normal reads or edits.
 perform pg_advisory_xact_lock(119811,11);
 end if;
 select couple_id into c from days_private.members where user_id=u and left_at is null;
 if action='read' then
 if c is null then return null; end if;
 select * into rel from days_private.couples where id=c and ended_at is null for share;
 if not found then return null; end if;
 return to_jsonb(rel)||jsonb_build_object(
 'notifications',(select notifications from days_private.members where user_id=u and couple_id=c),
 'people',(select jsonb_agg(jsonb_build_object('id',pr.id,'name',pr.nickname,'friend',pr.character_id) order by m.slot)
 from days_private.members m join public.profiles pr on pr.id=m.user_id where m.couple_id=c),
 'entries',coalesce((select jsonb_agg(e order by day desc nulls last,created_at desc) from days_private.entries e where couple_id=c),'[]'),
 'events',coalesce((select jsonb_agg(to_jsonb(e)||jsonb_build_object('exceptions',coalesce((select jsonb_agg(ex) from days_private.shared_events ex where ex.parent_id=e.id),'[]')))
 from days_private.shared_events e where calendar_id=c and parent_id is null),'[]'));
 end if;
 if c is null then
 if action='revoke' then delete from days_private.invites where sender=u; return null;
 elsif action='issue' then
 token:=replace(gen_random_uuid()::text,'-','');
 insert into days_private.invites values(u,sha256(convert_to(token,'UTF8')),now()+interval '24 hours')
 on conflict(sender) do update set digest=excluded.digest,expires=excluded.expires;
 return to_jsonb(token);
 end if;
 h:=sha256(convert_to(lower(trim(p->>'code')),'UTF8'));
 if action='review' then
 insert into days_private.invite_checks as t(actor,tries) values(u,1)
 on conflict(actor) do update set tries=case when t.window_start<now()-interval '10 min' then 1 else t.tries+1 end,
 window_start=case when t.window_start<now()-interval '10 min' then now() else t.window_start end,reviewed=null returning tries into attempts;
 if attempts>10 then return '{"error":"limit"}';end if;
 select sender into other_id from days_private.invites where digest=h and sender<>u and expires>now();
 if not found then return '{"error":"invalid"}'; end if;
 update days_private.invite_checks set reviewed=h where actor=u;
 return (select jsonb_build_object('name',nickname,'friend',character_id) from public.profiles where id=other_id);
 elsif action='accept' then
 select sender into other_id from days_private.invites where sender<>u and digest=h and expires>clock_timestamp()
 and exists(select from days_private.invite_checks where actor=u and reviewed=h) for update;
 if not found then raise exception 'invalid invite';end if;
 perform 1 from public.profiles where id in (u,other_id) order by id for key share;
 if (select count(*) from public.profiles where id in (u,other_id))<>2 then raise exception 'missing member';end if;
 insert into days_private.couples default values returning id into c;
 insert into days_private.members(user_id,couple_id,slot) values(other_id,c,1),(u,c,2);
 delete from days_private.invites where sender in (u,other_id);
 label:='커플 초대 수락';
 else raise exception 'not linked' using errcode='42501';
 end if;
 else
 if (p->>'couple')::uuid is distinct from c then raise exception 'wrong pair' using errcode='42501';end if;
 select * into rel from days_private.couples where id=c and ended_at is null for update;
 if not found then raise exception 'closed';end if;
 if action='disconnect' then perform days_private.archive_pair(c); return null;
 elsif action='preferences' then update days_private.members set notifications=(p->>'enabled')::boolean,changed=now() where couple_id=c and user_id=u;
 elsif action='profile' then
 if rel.revision is distinct from (p->>'revision')::int then raise exception 'conflict' using errcode='P0002';end if;
 if (p->>'since')::date not between date '0001-01-01' and (now() at time zone 'Asia/Seoul')::date then raise exception 'date';end if;
 update days_private.couples set nickname=trim(p->>'nickname'),since=(p->>'since')::date,show_dates=(p->>'show_dates')::boolean,revision=revision+1 where id=c;
 elsif action='event' then label:=days_private.write_shared(c,u,p);
 elsif action in ('save','delete','toggle') then
 if p->>'id' is not null then
 select * into entry from days_private.entries where id=(p->>'id')::uuid and couple_id=c for update;
 if not found or entry.revision is distinct from (p->>'revision')::int then raise exception 'conflict' using errcode='P0002';end if;
 if entry.kind='diary' and entry.author<>u then raise exception 'author';end if;
 end if;
 if action='delete' then delete from days_private.entries where id=entry.id and couple_id=c;
 elsif action='toggle' and entry.kind in ('todo','bucket') then
 update days_private.entries set completed_at=case when completed_at is null then now() end,
 completed_by=case when completed_at is null then u end,revision=revision+1 where id=entry.id;
 if entry.completed_at is null and entry.kind='todo' then label:='공유 할 일 완료';end if;
 elsif action='save' then
 photo_path:=p->>'photo';
 if photo_path is not null and photo_path is distinct from entry.photo and
 (not days_private.diary_access(photo_path,true) or not exists(select from storage.objects where bucket_id='days-diary' and name=photo_path)) then raise exception 'photo';end if;
 if p->>'day' is not null and (p->>'day')::date not between date '0001-01-01' and date '9999-12-31' then raise exception 'date';end if;
 if entry.id is null then
 insert into days_private.entries(couple_id,kind,title,note,day,assignee,author,photo) values(c,p->>'kind',trim(p->>'title'),p->>'note',(p->>'day')::date,(p->>'assignee')::uuid,u,photo_path);
 else
 update days_private.entries set title=trim(p->>'title'),note=p->>'note',day=(p->>'day')::date,assignee=(p->>'assignee')::uuid,photo=photo_path,revision=revision+1 where id=entry.id;
 end if;
 else raise exception 'invalid entry';end if;
 else raise exception 'action';end if;
 end if;
 if label is not null then insert into days_private.activity(couple_id,actor,label) values(c,u,label);end if;
 perform days_private.ping(c);
 return null;
end $$;
revoke all on function public.days_together(text,jsonb) from public,anon;
grant execute on function public.days_together(text,jsonb) to authenticated;
-- Account-scoped signal and notification history must not outlive a pair.
create function days_private.current_pair() returns text language sql stable security definer set search_path='' as $$
 select 'our:'||couple_id::text from days_private.members where user_id=days_private.days_active_user() and left_at is null
$$;
revoke all on function days_private.current_pair() from public,anon;
grant execute on function days_private.current_pair() to authenticated;
create policy together_history on public.notification_history as restrictive for select to authenticated
 using(calendar_id not like 'our:%' or calendar_id=days_private.current_pair());

-- Server-only projection. Existing Cron, user preferences, device claims and job keys remain authoritative.
create function public.days_together_sources(owner_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m days_private.members; pref public.notification_preferences; rel days_private.couples; daily date:=(now() at time zone 'Asia/Seoul')::date;
begin
 select * into m from days_private.members where user_id=owner_id and left_at is null and notifications;
 if not found then return '[]';end if;
 select * into pref from public.notification_preferences where user_id=owner_id and enabled;
 if not found then return '[]';end if;
 select * into strict rel from days_private.couples where id=m.couple_id and ended_at is null;
 return (
 with dates as (
 select 'd'||n as key,rel.since+n-1 as target,n||'일 기념일' as title from unnest(array[100,200,300,500,1000]) n
 union all select 'y'||y,(rel.since+make_interval(years=>y))::date,y||'주년' from generate_series(greatest(1,extract(year from daily)::int-extract(year from rel.since)::int-1),extract(year from daily)::int-extract(year from rel.since)::int+1) y
 union all select id::text,day,title from days_private.entries where couple_id=m.couple_id and kind='anniversary'
 ), sources as (
 select 'calendar' as k,e.id::text as src,case when e.all_day then 0 else pref.timed_minutes end as mins,e.updated_at as changed,
 to_jsonb(e)||jsonb_build_object('exceptions',coalesce((select jsonb_agg(x) from days_private.shared_events x where x.parent_id=e.id),'[]')) as item
 from days_private.shared_events e where e.calendar_id=m.couple_id and e.parent_id is null
 union all select 'dday',key,0,rel.created_at,jsonb_build_object('title',title,'target_date',target,'together','우리 기념일') from dates where target between daily-2 and daily+2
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
