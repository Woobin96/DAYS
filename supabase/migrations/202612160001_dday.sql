begin;

create table public.dday_items (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 revision integer not null default 1,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 title text not null check (length(btrim(title)) between 1 and 80),
 description text not null default '' check(length(description)<=2000),
 category text not null check(length(btrim(category)) between 1 and 24),
 target_date date not null check(target_date between date '0001-01-01' and date '9999-12-31'),
 start_date date,
 calculation_type text not null check(calculation_type in ('down','elapsed','inclusive')),
 annual boolean not null default false,
 leap_day_policy text not null default 'feb28' check(leap_day_policy in ('feb28','mar01')),
 auto_days boolean not null default false,
 milestones integer[] not null default '{}' check(cardinality(milestones)<=50 and
   coalesce(array_ndims(milestones),1)=1 and array_position(milestones,null) is null and
   0 < all(milestones) and 100000 >= all(milestones)),
 icon text not null check(length(icon)<=24),
 background_color text not null check(background_color ~ '^#[a-fA-F0-9]{6}$'),
 background_image_path text,
 text_color text not null check(text_color in ('auto','dark','light')),
 image_overlay int not null check(image_overlay between 0 and 100),
 zoom int not null check(zoom between 100 and 300),
 x int not null check(x between 0 and 100),
 y int not null check(y between 0 and 100),
 is_pinned boolean not null default false,
 is_featured boolean not null default false,
 show_in_calendar boolean not null default true,
 sort_order bigint not null default 0,
 check(start_date is null or (calculation_type='down' and start_date >= date '0001-01-01' and start_date<target_date)),
 check(background_image_path is null or background_image_path ~
   ('^'||user_id::text||'/'||id::text||'/[a-f0-9-]{36}[.]jpg$'))
);
create unique index dday_one_feature on public.dday_items(user_id) where is_featured;
create index dday_order on public.dday_items(user_id,is_pinned,sort_order);
create index dday_dates on public.dday_items(user_id,target_date);

-- Pending uploads and replaced images are retained for cleanup via Storage API.
create table public.dday_image_jobs (
 user_id uuid not null references auth.users(id) on delete cascade,
 path text not null check(path ~ ('^'||user_id::text||'/[a-f0-9-]{36}/[a-f0-9-]{36}[.]jpg$')),
 created_at timestamptz not null default now(),
 primary key(user_id,path)
);
alter table public.dday_items enable row level security;
alter table public.dday_image_jobs enable row level security;
revoke all on public.dday_items,public.dday_image_jobs from public,anon,authenticated;
grant select,delete on public.dday_items,public.dday_image_jobs to authenticated;
grant insert(user_id,path) on public.dday_image_jobs to authenticated;
grant insert(id,user_id,title,description,category,target_date,start_date,calculation_type,
 annual,leap_day_policy,auto_days,milestones,icon,background_color,background_image_path,
 text_color,image_overlay,zoom,x,y,is_pinned,is_featured,show_in_calendar,sort_order),
 update(title,description,category,target_date,start_date,calculation_type,
 annual,leap_day_policy,auto_days,milestones,icon,background_color,background_image_path,
 text_color,image_overlay,zoom,x,y,is_pinned,is_featured,show_in_calendar,sort_order)
 on public.dday_items to authenticated;

create policy dday_read on public.dday_items for select to authenticated
 using(user_id=(select days_private.days_active_user()));
create policy dday_insert on public.dday_items for insert to authenticated
 with check(user_id=(select days_private.days_active_user()));
create policy dday_update on public.dday_items for update to authenticated
 using(user_id=(select days_private.days_active_user()))
 with check(user_id=(select days_private.days_active_user()));
create policy dday_delete on public.dday_items for delete to authenticated
 using(user_id=(select days_private.days_active_user()));
create policy job_read on public.dday_image_jobs for select to authenticated
 using(user_id=(select days_private.days_active_user()));
create policy job_insert on public.dday_image_jobs for insert to authenticated
 with check(user_id=(select days_private.days_active_user()));
create policy job_delete on public.dday_image_jobs for delete to authenticated
 using(user_id=(select days_private.days_active_user()));

create function days_private.dday_change() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if tg_op<>'INSERT' and old.background_image_path is not null and
    (tg_op='DELETE' or old.background_image_path is distinct from new.background_image_path) then
   insert into public.dday_image_jobs(user_id,path) values(old.user_id,old.background_image_path)
    on conflict do nothing;
 end if;
 if tg_op='DELETE' then return old; end if;
 if new.is_featured and (tg_op='INSERT' or not old.is_featured) then
   perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,42));
   update public.dday_items set is_featured=false
    where user_id=new.user_id and is_featured and id<>new.id;
 end if;
 if tg_op='UPDATE' then
   new.revision:=old.revision+1;
   new.updated_at:=now();
 end if;
 if new.background_image_path is not null then
   delete from public.dday_image_jobs where user_id=new.user_id and path=new.background_image_path;
 end if;
 return new;
end $$;
revoke all on function days_private.dday_change() from public,anon,authenticated;
create trigger dday_change before insert or update or delete on public.dday_items
 for each row execute function days_private.dday_change();

create function public.days_order_ddays(ids uuid[]) returns void
language plpgsql security invoker set search_path='' as $$
declare owner_id uuid:=days_private.days_active_user(); n integer;
begin
 if owner_id is null or ids is null or cardinality(ids)<>(select count(*) from public.dday_items where user_id=owner_id)
 then raise exception 'refresh order'; end if;
 update public.dday_items d set sort_order=s.position
 from unnest(ids) with ordinality as s(id,position)
 where d.user_id=owner_id and d.id=s.id;
 get diagnostics n=row_count;
 if n<>cardinality(ids) then raise exception 'refresh order'; end if;
end $$;
revoke all on function public.days_order_ddays(uuid[]) from public,anon;
grant execute on function public.days_order_ddays(uuid[]) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('dday-images','dday-images',false,5242880,array['image/jpeg']);
create policy dday_image_read on storage.objects for select to authenticated
 using(bucket_id='dday-images' and split_part(name,'/',1)=(select days_private.days_active_user())::text);
create policy dday_image_add on storage.objects for insert to authenticated
 with check(bucket_id='dday-images' and split_part(name,'/',1)=(select days_private.days_active_user())::text
   and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}/[a-f0-9-]{36}[.]jpg$');
create policy dday_image_remove on storage.objects for delete to authenticated
 using(bucket_id='dday-images' and split_part(name,'/',1)=(select days_private.days_active_user())::text
   and not exists(select 1 from public.dday_items d where d.background_image_path=storage.objects.name));
commit;
