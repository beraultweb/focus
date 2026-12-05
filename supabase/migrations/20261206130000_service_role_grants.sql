-- The Edge Function send-reminders runs as service_role (it serves every user, past RLS).
-- On this project that role starts with no right on our tables, so give it exactly what the
-- function uses: read the data to plan reminders, keep the subscriptions tidy, write the log.

grant select on public.tasks, public.habits, public.routines, public.habit_logs, public.settings
  to service_role;

grant select, delete on public.push_subscriptions to service_role;

grant select, insert on public.reminder_log to service_role;
grant usage on sequence public.reminder_log_id_seq to service_role;
