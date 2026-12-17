-- Account Center: allow a user to create their own `profiles` row.
--
-- The `profiles` row is created for a new user by the `handle_new_user`
-- trigger, so the table only ever needed SELECT and UPDATE. The Account
-- Center's save handler used an upsert, and PostgREST turns an upsert into an
-- INSERT when the row is missing. With no INSERT policy the statement was
-- rejected with
--
--   42501 new row violates row-level security policy for table "profiles"
--
-- so "Save" on the Edit profile screen never wrote anything.
--
-- The save handler now updates first and inserts only when no row comes back,
-- so this policy is the safety net for a profile row that was never created
-- (for example a user created before the trigger existed).
--
-- The policy grants nothing beyond what the owner already has: it only ever
-- matches auth.uid(), exactly like the existing SELECT and UPDATE policies.

drop policy if exists "profiles own insert" on public.profiles;

create policy "profiles own insert" on public.profiles
  for insert to authenticated
  with check (id = auth.uid());
