-- Run once after configuring Vault and deploying the function.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('days-notifications','* * * * *',$$
 select net.http_post(
 url := (select decrypted_secret from vault.decrypted_secrets where name='days_project_url') || '/functions/v1/notifications',
 headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='days_notification_secret')),
 body := '{}'::jsonb, timeout_milliseconds := 55000);
$$);
