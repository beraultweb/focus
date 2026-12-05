-- Every minute, the database calls the Edge Function send-reminders.
-- Not run by the PGlite tests (no pg_cron or pg_net there): checked online with the test
-- notification and the job history (Integrations → Cron).
--
-- Two values live in the Vault, added by hand once (see docs/guides/deploiement.md):
--   project_url  https://<reference>.supabase.co
--   cron_secret  the secret also given to the function as CRON_SECRET (never in git)

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net;

select cron.schedule(
  'send-reminders',
  '* * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
      || '/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
  $$
);

-- The log only serves to avoid duplicates: a month is plenty.
select cron.schedule(
  'purge-reminder-log',
  '0 3 * * *',
  $$ delete from public.reminder_log where sent_at < now() - interval '30 days' $$
);
