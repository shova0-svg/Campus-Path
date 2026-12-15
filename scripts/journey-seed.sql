-- Seeds the two browser-journey test accounts on the linked Supabase project.
--
-- Used by `npm run test:journey` (via scripts/shop-journey.mjs) and by the
-- GitHub Actions workflow, so the journey test never depends on manual setup
-- and never needs a service-role key.
--
-- Idempotent: safe to run repeatedly. The accounts use fixed UUIDs, so a
-- re-run reuses the same rows instead of piling up accounts.
--
-- Apply with:
--   SUPABASE_PROJECT_ID=<ref> supabase db query --remote --yes --file scripts/journey-seed.sql
--
-- Why the accounts are created with SQL rather than the signup API:
--   * the signup endpoint is email-rate-limited on the live project, and
--   * a hand-written auth.users row needs every token column set to '' (not
--     NULL) or GoTrue fails with "Database error querying schema". `phone`
--     must stay NULL because it has a unique index.

-- ---------------------------------------------------------------- seller
insert into auth.users (
  id, email, raw_user_meta_data, aud, role, created_at, updated_at, instance_id,
  email_confirmed_at, encrypted_password,
  confirmation_token, recovery_token, email_change_token_new,
  email_change_token_current, email_change, phone_change, reauthentication_token
) values (
  'aaaaaaaa-0000-4000-8000-000000000001',
  'zz-test-journey-seller@example.test',
  '{"display_name":"journey_seller"}'::jsonb,
  'authenticated', 'authenticated', now(), now(),
  '00000000-0000-0000-0000-000000000000',
  now(), crypt('Journey!23456789', gen_salt('bf')),
  '', '', '', '', '', '', ''
)
on conflict (id) do update
  set encrypted_password = excluded.encrypted_password,
      email_confirmed_at = now(),
      confirmation_token = '',
      recovery_token = '',
      email_change_token_new = '',
      email_change_token_current = '',
      email_change = '',
      phone_change = '',
      updated_at = now();

-- ---------------------------------------------------------------- buyer
insert into auth.users (
  id, email, raw_user_meta_data, aud, role, created_at, updated_at, instance_id,
  email_confirmed_at, encrypted_password,
  confirmation_token, recovery_token, email_change_token_new,
  email_change_token_current, email_change, phone_change, reauthentication_token
) values (
  'aaaaaaaa-0000-4000-8000-000000000002',
  'zz-test-journey-buyer@example.test',
  '{"display_name":"journey_buyer"}'::jsonb,
  'authenticated', 'authenticated', now(), now(),
  '00000000-0000-0000-0000-000000000000',
  now(), crypt('Journey!23456789', gen_salt('bf')),
  '', '', '', '', '', '', ''
)
on conflict (id) do update
  set encrypted_password = excluded.encrypted_password,
      email_confirmed_at = now(),
      confirmation_token = '',
      recovery_token = '',
      email_change_token_new = '',
      email_change_token_current = '',
      email_change = '',
      phone_change = '',
      updated_at = now();

-- ------------------------------------------------------------- identities
-- GoTrue needs an identity row for password sign-in to resolve the provider.
insert into auth.identities (
  id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
) values
  (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000001',
   '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","email":"zz-test-journey-seller@example.test"}'::jsonb,
   'email', now(), now(), now()),
  (gen_random_uuid(), 'aaaaaaaa-0000-4000-8000-000000000002',
   'aaaaaaaa-0000-4000-8000-000000000002',
   '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","email":"zz-test-journey-buyer@example.test"}'::jsonb,
   'email', now(), now(), now())
on conflict do nothing;

-- --------------------------------------------------------------- profiles
-- public.profiles.id references auth.users(id), so the auth rows must exist
-- first.
insert into public.profiles (id, display_name)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'journey_seller'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'journey_buyer')
on conflict (id) do update set display_name = excluded.display_name;

-- ------------------------------------------------------- test institute
-- The journey listings must not sit in a real institute. This institute
-- exists only for the test accounts and is removed again by the cleanup
-- script, so a stray listing can never show up in a real student's shop.
insert into public.institutes (id, name, division, is_government)
values ('zz-test-journey', 'ZZ Test Institute', 'Rajshahi', false)
on conflict (id) do update set name = excluded.name;

-- The shop institute comes from the student's profile (see
-- currentShopInstitute() in src/lib/shop-scope.ts), so both test accounts
-- need a student profile pointing at the test institute.
insert into public.student_profiles (user_id, institute_id, department, semester, shift)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'zz-test-journey', 'Computer Science & Technology', 1, 'Morning'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'zz-test-journey', 'Computer Science & Technology', 1, 'Morning')
on conflict (user_id) do update
  set institute_id = excluded.institute_id,
      department = excluded.department,
      semester = excluded.semester,
      shift = excluded.shift;

-- ------------------------------------------------------------- app meta
-- GoTrue reads the provider list from raw_app_meta_data.
update auth.users
   set raw_app_meta_data = '{"provider":"email","providers":["email"]}'::jsonb
 where id in (
   'aaaaaaaa-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000002'
 );

select 'journey accounts ready' as status,
       count(*)::text as accounts
  from auth.users
 where id in (
   'aaaaaaaa-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000002'
 );
