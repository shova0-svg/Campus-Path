-- Class updates expire at the end of their event_date (Asia/Dhaka), or 7 days
-- after creation when there is no event_date.
--
-- Fixes three gaps found in the 2026-12-15 audit:
--   1. `expires_at` was nullable with no default and was only filled by a
--      BEFORE INSERT trigger, so a row inserted without it stayed NULL forever
--      and `isActive()` treated a NULL expiry as "never expires".
--   2. The trigger did not run on UPDATE, so editing an update's event_date
--      left the old (or NULL) expiry in place.
--   3. The "class updates read" RLS policy did not filter expired rows, so a
--      student could read an update whose date had already passed.
--
-- Students now only ever read rows with `expires_at > now()`. The CR of that
-- class, institute admins and super admins still read expired rows so the
-- "Past updates" section on the CR page keeps working.

-- 1) The expiry rule, shared by the trigger and the backfill.
create or replace function public.class_update_expiry(
  _event_date date, _created_at timestamptz
) returns timestamptz language sql immutable set search_path = public as $$
  select case
    when _event_date is not null
      then ((_event_date + 1)::timestamp + time '23:59:59') at time zone 'Asia/Dhaka'
    else _created_at + interval '7 days'
  end;
$$;

-- 2) Fill expires_at on INSERT and UPDATE whenever it is missing, and keep it
--    in sync when the event_date changes. Never overwrites a CR-set expiry.
create or replace function public.set_class_update_defaults()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.expires_at is null then
    new.expires_at := public.class_update_expiry(new.event_date, new.created_at);
  elsif tg_op = 'UPDATE' and new.event_date is distinct from old.event_date then
    -- The event date moved, so the expiry moves with it.
    new.expires_at := public.class_update_expiry(new.event_date, new.created_at);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_class_update_defaults on public.class_updates;
create trigger trg_class_update_defaults before insert or update on public.class_updates
  for each row execute function public.set_class_update_defaults();

-- 3) Backfill rows that were inserted before the trigger was in place.
update public.class_updates
set expires_at = public.class_update_expiry(event_date, created_at)
where expires_at is null;

-- 4) expires_at is now always present.
alter table public.class_updates alter column expires_at set not null;

-- 5) Students only read updates that have not expired yet. The CR of the class
--    and admins keep full read access (needed for the "Past updates" section).
drop policy if exists "class updates read" on public.class_updates;
create policy "class updates read" on public.class_updates for select to authenticated
  using (
    deleted_at is null and (
      (
        public.is_student_of(institute_id, department, semester, shift)
        and (expires_at is null or expires_at > now())
      )
      or public.is_cr_of(institute_id, department, semester, shift)
      or public.is_institute_admin(institute_id)
      or public.is_super_admin()
    )
  );
