begin;

-- Text is versioned with the app. Only the public document registry is readable anonymously.
create table public.legal_documents (
  kind text not null check(kind in ('terms','privacy','collection')),
  version text not null check(length(version) between 1 and 48),
  purpose text not null check(purpose in ('notice','required','optional')),
  draft boolean not null default true,
  published_at timestamptz,
  primary key(kind,version),
  check ((kind='privacy') = (purpose='notice'))
);
insert into public.legal_documents(kind,version,purpose) values
 ('terms','draft-2026.12.16','required'),('privacy','draft-2026.12.16','notice');
alter table public.legal_documents enable row level security;
revoke all on public.legal_documents from public,anon,authenticated;
grant select on public.legal_documents to anon,authenticated;
create policy documents_read on public.legal_documents for select to anon,authenticated
  using (draft or published_at <= now());

create table public.user_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default days_private.days_active_user() references auth.users(id) on delete cascade,
  kind text not null, version text not null,
  decision text not null check(decision in ('read','agree','decline','withdraw')),
  recorded_at timestamptz not null default now(),
  foreign key(kind,version) references public.legal_documents(kind,version)
);
create index consent_history on public.user_consents(user_id,recorded_at desc);
alter table public.user_consents enable row level security;
revoke all on public.user_consents from public,anon,authenticated;
grant select,insert(kind,version,decision) on public.user_consents to authenticated;
create policy consent_read on public.user_consents for select to authenticated
 using(user_id=(select days_private.days_active_user()));
create policy consent_append on public.user_consents for insert to authenticated
 with check(user_id=(select days_private.days_active_user()) and exists(
   select 1 from public.legal_documents d where d.kind=user_consents.kind and d.version=user_consents.version
   and (decision='read' or (not d.draft and d.purpose<>'notice' and d.published_at<=now()))
 ));

-- Only the authenticated Edge Function's admin client can enumerate storage keys.
create function public.days_removal_files(owner_id uuid) returns table(path text)
language sql stable security definer set search_path='' as $$
 select o.name from storage.objects o
 where o.bucket_id='dday-images' and split_part(o.name,'/',1)=owner_id::text
 order by o.name limit 100
$$;
revoke all on function public.days_removal_files(uuid) from public,anon,authenticated;
grant execute on function public.days_removal_files(uuid) to service_role;

-- Phase 04 queues old photo paths during DELETE. Run it while the FK parent still exists.
create function days_private.before_account_removal() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.days_removal_files(old.id)) then
    raise exception 'remaining DAYS images';
 end if;
 -- Remove occurrence references before the task_lists FK cascade checks them.
 delete from public.task_items where user_id=old.id;
 delete from public.dday_items where user_id=old.id;
 return old;
end $$;
revoke all on function days_private.before_account_removal() from public,anon,authenticated;
create trigger days_before_account_removal before delete on auth.users
 for each row execute function days_private.before_account_removal();
commit;
