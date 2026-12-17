-- Account Center write permissions.
--
-- The `profiles` row is created for a new user by the `handle_new_user`
-- trigger, so the table only ever needed SELECT and UPDATE. The Account
-- Center's save handler used an upsert, and PostgREST turns an upsert into an
-- INSERT when the row is missing. With no INSERT policy the statement was
-- rejected with
--
--   42501 new row violates row-level security policy for table "profiles"
--
-- so "Save" on the Edit profile screen never wrote anything. The same applies
-- to `user_settings`, whose row the `handle_new_user_settings` trigger
-- creates: an upsert there failed with a duplicate-key error.
--
-- This migration adds the missing INSERT policies so a row can be created by
-- its owner, and nothing else: the policies still only ever match auth.uid().

-- 1. profiles ---------------------------------------------------------------
drop policy if exists "profiles own insert" on public.profiles;
create policy "profiles own insert" on public.profiles for insert to authenticated
  with check (id = auth.uid());

-- 2. user_settings ----------------------------------------------------------
drop policy if exists "user_settings own insert" on public.user_settings;
create policy "user_settings own insert" on public.user_settings for insert to authenticated
  with check (id = auth.uid());
