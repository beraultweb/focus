-- « Ce soir » becomes a mark on the task instead of the hour 19:00 (phase 6.1, timeline):
-- an evening task has no hour until it is placed on the timeline.

alter table public.tasks add column evening boolean not null default false;

-- Until now the « Ce soir » chip was the way 19:00 got set: open tasks from today on at
-- 19:00 become evening tasks. A newer client time makes every device take the change.
update public.tasks
  set evening = true, time = null, client_updated_at = now()
  where status = 'open' and deleted_at is null and time = '19:00' and date >= current_date;
