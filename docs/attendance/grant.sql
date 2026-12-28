-- Replace with the developer's verified Auth UID only. SQL Editor only.
insert into public.friend_admin_entitlements(user_id,enabled)
values ('YOUR_DEVELOPER_UID'::uuid,true)
on conflict(user_id) do update set enabled=true, granted_at=now(), revoked_at=null;
