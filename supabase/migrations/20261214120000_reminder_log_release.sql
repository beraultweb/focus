-- A push the service could not take now (overloaded, too many requests, unreachable) is tried
-- again the next minute: the reminder function gives its claim back by deleting the log row.
grant delete on public.reminder_log to service_role;
