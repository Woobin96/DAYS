begin;

create table public.task_lists (
 user_id uuid not null references auth.users(id) on delete cascade,
 id text not null check(length(id) between 1 and 64),
 name text not null check(length(btrim(name)) between 1 and 30),
 icon text not null check(length(icon) between 1 and 16),
 color text not null check(color in ('primary','blue','purple','warning','success','error','muted')),
 sort_order integer not null check(sort_order between 0 and 999999),
 primary key(user_id,id), unique(user_id,name)
);

create function days_private.seed_task_lists(owner_id uuid) returns void
language sql security definer set search_path='' as $$
 insert into public.task_lists(user_id,id,name,icon,color,sort_order) values
 (owner_id,'personal','개인','☀','primary',1),(owner_id,'work','업무','▣','blue',2),
 (owner_id,'study','공부','✎','purple',3),(owner_id,'exercise','운동','⚡','warning',4),
 (owner_id,'travel','여행','✈','success',5),(owner_id,'shopping','쇼핑','◇','primary',6),
 (owner_id,'health','건강','♡','error',7),(owner_id,'other','기타','∙','muted',8)
$$;
create function days_private.task_signup() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform days_private.seed_task_lists(new.id);
 return new;
end $$;
revoke all on function days_private.seed_task_lists(uuid),days_private.task_signup() from public,anon,authenticated;
create trigger days_signup_tasks after insert on auth.users for each row execute function days_private.task_signup();
select days_private.seed_task_lists(id) from auth.users;

create function days_private.valid_checklist(items jsonb) returns boolean
language sql immutable set search_path='' as $$
 select jsonb_array_length(items)<=100 and count(*)=count(distinct s->>'id')
 and coalesce(bool_and(coalesce(jsonb_typeof(s->'id')='string' and length(s->>'id') between 1 and 64
 and jsonb_typeof(s->'done')='boolean' and jsonb_typeof(s->'title')='string'
 and length(btrim(s->>'title')) between 1 and 160 and not (s ? 'subitems'),false)),true)
 from jsonb_array_elements(items) s
$$;
revoke all on function days_private.valid_checklist(jsonb) from public,anon;
grant execute on function days_private.valid_checklist(jsonb) to authenticated;

create table public.task_items (
 user_id uuid not null references auth.users(id) on delete cascade,
 id uuid not null,
 list_id text not null default 'personal',
 title text not null check(length(btrim(title)) between 1 and 160),
 description text not null default '' check(length(description)<=3000),
 priority text not null default 'normal' check(priority in ('urgent','high','normal','low')),
 start_date date, due_date date, due_time text check(due_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
 timezone text not null default 'Asia/Seoul',
 recurrence_rule jsonb, cutoff date,
 completed_at timestamptz, reminder_minutes integer check(reminder_minutes between 0 and 525600),
 show_in_calendar boolean not null default true, sort_order integer not null default 0 check(sort_order between 0 and 999999),
 subitems jsonb not null default '[]' check(days_private.valid_checklist(subitems)),
 revision integer not null default 1,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 primary key(user_id,id),
 foreign key(user_id,list_id) references public.task_lists(user_id,id),
 check(start_date is null or due_date is null or start_date<=due_date),
 check(due_date is null or due_date between date '0001-01-01' and date '9999-12-31'),
 check(due_date is not null or (due_time is null and recurrence_rule is null and reminder_minutes is null)),
 check(recurrence_rule is null or (completed_at is null and coalesce(
   recurrence_rule->>'kind' in ('daily','weekday','weekend','weekly','monthly','yearly','custom')
   and (recurrence_rule->>'interval')::int between 1 and 999
   and jsonb_typeof(recurrence_rule->'days')='array'
   and (recurrence_rule->>'kind'<>'custom' or jsonb_array_length(recurrence_rule->'days')>0)
   and coalesce((recurrence_rule->>'count')::int,1) between 1 and 100000
   and coalesce((recurrence_rule->>'until')::date,due_date)>=due_date
   and (recurrence_rule->>'count' is null or recurrence_rule->>'until' is null),false)))
);
create table public.task_occurrences (
 like public.task_items including defaults including constraints,
 original_date date not null, cancelled boolean not null default false,
 primary key(user_id,id,original_date),
 foreign key(user_id,id) references public.task_items(user_id,id) on delete cascade,
 foreign key(user_id,list_id) references public.task_lists(user_id,id),
 check(recurrence_rule is null and due_date is not null)
);
create index task_dates on public.task_items(user_id,due_date);
create index task_lists_items on public.task_items(user_id,list_id);
create index task_occ_dates on public.task_occurrences(user_id,due_date);
create index task_occ_lists on public.task_occurrences(user_id,list_id);

do $$
declare t text;
begin
 foreach t in array array['task_lists','task_items','task_occurrences'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated',t);
  execute format('grant select,insert,delete on public.%I to authenticated',t);
  execute format('create policy task_read on public.%I for select to authenticated using (user_id=(select days_private.days_active_user()))',t);
  execute format('create policy task_add on public.%I for insert to authenticated with check(user_id=(select days_private.days_active_user()))',t);
  execute format('create policy task_edit on public.%I for update to authenticated using(user_id=(select days_private.days_active_user())) with check(user_id=(select days_private.days_active_user()))',t);
  execute format('create policy task_remove on public.%I for delete to authenticated using(user_id=(select days_private.days_active_user()) %s)',t,
   case when t='task_lists' then 'and id<>''personal''' else '' end);
 end loop;
end $$;
grant update(name,icon,color,sort_order) on public.task_lists to authenticated;
grant update(title,description,list_id,priority,start_date,due_date,due_time,timezone,recurrence_rule,cutoff,completed_at,
 reminder_minutes,show_in_calendar,sort_order,subitems,revision,updated_at) on public.task_items, public.task_occurrences to authenticated;
grant update(cancelled) on public.task_occurrences to authenticated;

create function public.days_task_page(p_from date,p_to date,p_scope text,p_after uuid,p_search text default '')
returns jsonb language sql stable security invoker set search_path='' as $$
 with page as (
 select t.* from public.task_items t
 where p_to>p_from and p_to-p_from<=93 and (p_after is null or t.id>p_after)
 and ((t.recurrence_rule is null and (p_scope='all' or (p_scope='today' and t.completed_at is null and t.due_date<p_from)
  or (t.due_date>=p_from and t.due_date<p_to)))
  or (t.recurrence_rule is not null and t.due_date<p_to and (t.cutoff is null or t.cutoff>p_from))
  or exists (select 1 from public.task_occurrences o where o.user_id=t.user_id and o.id=t.id and o.due_date>=p_from and o.due_date<p_to))
 and (coalesce(btrim(p_search),'')='' or exists (
   select 1 from (
     select t.title,t.description,t.subitems,t.list_id
     union all
     select x.title,x.description,x.subitems,x.list_id from public.task_occurrences x
      where x.user_id=t.user_id and x.id=t.id and x.due_date>=p_from and x.due_date<p_to and not x.cancelled
   ) v join public.task_lists l on l.user_id=t.user_id and l.id=v.list_id
   where strpos(lower(concat_ws(' ',v.title,v.description,l.name,v.subitems::text)),lower(btrim(p_search)))>0))
 order by t.id limit 50)
 select coalesce(jsonb_agg(to_jsonb(t)||jsonb_build_object('exceptions',coalesce((
 select jsonb_agg(to_jsonb(o)) from public.task_occurrences o where o.user_id=t.user_id and o.id=t.id
 and ((o.original_date>=p_from and o.original_date<p_to) or (o.due_date>=p_from and o.due_date<p_to))
 ),'[]'::jsonb)) order by t.id),'[]'::jsonb) from page t
$$;

create function public.days_task_write(p_id uuid,p_revision integer,p_op text,p_day date,p_data jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare owner_id uuid:=days_private.days_active_user(); oldrow public.task_items; v public.task_items;
begin
 if owner_id is null then raise exception 'no session'; end if;
 if p_revision<>0 then
  select * into oldrow from public.task_items where user_id=owner_id and id=p_id for update;
  if not found or oldrow.revision<>p_revision then raise exception 'stale' using errcode='P0002'; end if;
  if p_op='delete' then delete from public.task_items where user_id=owner_id and id=p_id;return 0; end if;
 elsif p_op<>'save' then raise exception 'invalid operation';
 end if;
 v:=jsonb_populate_record(null::public.task_items,p_data);
 if p_op='save' then
  if p_revision=0 then
   insert into public.task_items(user_id,id,title,description,list_id,priority,start_date,due_date,due_time,timezone,
    recurrence_rule,completed_at,reminder_minutes,show_in_calendar,sort_order,subitems)
   values(owner_id,p_id,v.title,v.description,v.list_id,v.priority,v.start_date,v.due_date,v.due_time,v.timezone,
    v.recurrence_rule,v.completed_at,v.reminder_minutes,v.show_in_calendar,v.sort_order,v.subitems);
   return 1;
  end if;
  -- Converting an already finished single item must not erase its recorded completion.
  if oldrow.recurrence_rule is null and oldrow.completed_at is not null and oldrow.due_date is not null and v.recurrence_rule is not null then
   insert into public.task_occurrences(user_id,id,original_date,title,description,list_id,priority,start_date,due_date,
    due_time,timezone,completed_at,reminder_minutes,show_in_calendar,sort_order,subitems)
   values(owner_id,p_id,oldrow.due_date,oldrow.title,oldrow.description,oldrow.list_id,oldrow.priority,
    oldrow.start_date,oldrow.due_date,oldrow.due_time,oldrow.timezone,oldrow.completed_at,oldrow.reminder_minutes,
    oldrow.show_in_calendar,oldrow.sort_order,oldrow.subitems) on conflict do nothing;
  end if;
  update public.task_items set title=v.title,description=v.description,list_id=v.list_id,priority=v.priority,
   start_date=v.start_date,due_date=v.due_date,due_time=v.due_time,timezone=v.timezone,recurrence_rule=v.recurrence_rule,
   completed_at=v.completed_at,reminder_minutes=v.reminder_minutes,show_in_calendar=v.show_in_calendar,
   sort_order=v.sort_order,subitems=v.subitems where user_id=owner_id and id=p_id;
 elsif p_day is not null and oldrow.recurrence_rule is not null and p_op='truncate' then
  update public.task_items set cutoff=least(cutoff,p_day) where user_id=owner_id and id=p_id;
 elsif p_day is not null and p_op in ('override','skip') and (oldrow.recurrence_rule is not null or
  exists(select 1 from public.task_occurrences where user_id=owner_id and id=p_id and original_date=p_day)) then
  insert into public.task_occurrences(user_id,id,original_date,cancelled,title,description,list_id,priority,start_date,
   due_date,due_time,timezone,completed_at,reminder_minutes,show_in_calendar,sort_order,subitems)
  values(owner_id,p_id,p_day,p_op='skip',v.title,v.description,v.list_id,v.priority,v.start_date,v.due_date,
   v.due_time,v.timezone,v.completed_at,v.reminder_minutes,v.show_in_calendar,v.sort_order,v.subitems)
  on conflict(user_id,id,original_date) do update set cancelled=excluded.cancelled,title=v.title,description=v.description,
   list_id=v.list_id,priority=v.priority,start_date=v.start_date,due_date=v.due_date,due_time=v.due_time,timezone=v.timezone,
   completed_at=v.completed_at,reminder_minutes=v.reminder_minutes,show_in_calendar=v.show_in_calendar,
   sort_order=v.sort_order,subitems=v.subitems,updated_at=now();
 else raise exception 'invalid operation'; end if;
 update public.task_items set revision=revision+1,updated_at=now() where user_id=owner_id and id=p_id;
 return p_revision+1;
end $$;

create function public.days_task_move_list(source_id text,target_id text)
returns void language plpgsql security invoker set search_path='' as $$
declare owner_id uuid:=days_private.days_active_user();
begin
 if source_id='personal' or source_id=target_id or not exists(select 1 from public.task_lists where user_id=owner_id and id=target_id)
 then raise exception 'invalid list';end if;
 update public.task_items t set revision=revision+1,updated_at=now(),list_id=case when list_id=source_id then target_id else list_id end
 where user_id=owner_id and (list_id=source_id or exists(select 1 from public.task_occurrences o where o.user_id=owner_id and o.id=t.id and o.list_id=source_id));
 update public.task_occurrences set list_id=target_id,updated_at=now() where user_id=owner_id and list_id=source_id;
 delete from public.task_lists where user_id=owner_id and id=source_id;
 if not found then raise exception 'missing list'; end if;
end $$;
revoke all on function public.days_task_page(date,date,text,uuid,text),public.days_task_write(uuid,integer,text,date,jsonb),public.days_task_move_list(text,text) from public,anon;
grant execute on function public.days_task_page(date,date,text,uuid,text),public.days_task_write(uuid,integer,text,date,jsonb),public.days_task_move_list(text,text) to authenticated;
commit;
