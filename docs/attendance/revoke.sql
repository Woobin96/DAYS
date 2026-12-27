-- SQL Editor only. Unowned active characters fall back to a permanent friend.
update public.friend_admin_entitlements set enabled=false,revoked_at=now()
where user_id='YOUR_DEVELOPER_UID'::uuid and enabled;
