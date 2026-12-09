-- What the push services answered for each reminder (« ok », « gone », « error 403 », one per
-- subscription), so a notification that never arrived can be traced to Apple or to the phone.
alter table public.reminder_log add column push_result text;

-- The reminder function fills it in after sending; it can change nothing else in the log.
grant update (push_result) on public.reminder_log to service_role;
