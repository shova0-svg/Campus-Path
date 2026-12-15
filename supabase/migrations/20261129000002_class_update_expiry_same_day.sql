-- Correct the class-update expiry by one day.
--
-- The trigger in `20261124000001_cr.sql` computed
--   expires_at = (event_date + 1 day) at 23:59:59 Asia/Dhaka
-- but the rule is "visible until the END of the event_date itself", i.e.
--   expires_at = event_date at 23:59:59 Asia/Dhaka
-- The old expression therefore kept every update alive for exactly one extra
-- day (verified live: an update dated 2026-11-29 expired 2026-11-30 23:59:59
-- instead of 2026-11-29 23:59:59 — 24 hours too late).
--
-- This migration fixes the rule, re-applies it to the existing rows and
-- recreates the read policy so students only ever see rows that have not
-- expired yet.

create or replace function public.class_update_expiry(
  _event_date date, _created_at timestamptz
) returns timestamptz language sql immutable set search_path = public as $$
  select case
    when _event_date is not null
      then (_event_date::timestamp + time '23:59:59') at time zone 'Asia/Dhaka'
    else _created_at + interval '7 days'
  end;
$$;

create or replace function public.set_class_update_defaults()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.expires_at is null then
    new.expires_at := public.class_update_expiry(new.event_date, new.created_at);
  elsif tg_op = 'UPDATE' and new.event_date is distinct from old.event_date then
    new.expires_at := public.class_update_expiry(new.event_date, new.created_at);
  end if;
  return new;
end;
$$;

-- Re-apply the corrected expiry to the rows that already carry one, so the
-- live data matches the corrected rule.
update public.class_updates
set expires_at = public.class_update_expiry(event_date, created_at)
where expires_at is distinct from public.class_update_expiry(event_date, created_at);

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
