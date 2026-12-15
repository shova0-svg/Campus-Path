-- Align the class-update expiry to the last millisecond of the event date.
--
-- The rule is "visible until the END of the event_date (23:59:59)", so the
-- update must still be visible during the whole 23:59:59 second and only
-- disappear at 00:00:00 of the next day.
--
-- The read policy uses `expires_at > now()`, so an expiry of exactly 23:59:59
-- would hide the update one second early. The expiry is therefore moved to
-- 23:59:59.999, which keeps it visible through 23:59:59 and hides it from
-- 00:00:00 onwards.

create or replace function public.class_update_expiry(
  _event_date date, _created_at timestamptz
) returns timestamptz language sql immutable set search_path = public as $$
  select case
    when _event_date is not null
      then (_event_date::timestamp + time '23:59:59.999') at time zone 'Asia/Dhaka'
    else _created_at + interval '7 days'
  end;
$$;

update public.class_updates
set expires_at = public.class_update_expiry(event_date, created_at)
where expires_at is distinct from public.class_update_expiry(event_date, created_at);
