-- Live proof for Task 1 (expired class updates).
--
-- Creates a throw-away class, three accounts and three updates (yesterday,
-- today, tomorrow) so the read behaviour of every role can be checked against
-- the real backend through the PostgREST API (the CLI connects as a role that
-- bypasses RLS, so RLS must be exercised over the API with a real JWT).
--
-- Everything it creates is removed again by scripts/class-update-cleanup.sql.
--
-- Apply with:
--   SUPABASE_PROJECT_ID=<ref> supabase db query --remote --yes --file scripts/class-update-seed.sql

-- ------------------------------------------------------------------- accounts
insert into auth.users (
  id, email, raw_user_meta_data, aud, role, created_at, updated_at, instance_id,
  email_confirmed_at, encrypted_password,
  confirmation_token, recovery_token, email_change_token_new,
  email_change_token_current, email_change, phone_change, reauthentication_token
) values
  ('bbbbbbbb-0000-4000-8000-000000000001',
   'zz-test-expiry-student@example.test',
   '{"display_name":"exp_student"}'::jsonb,
   'authenticated', 'authenticated', now(), now(),
   '00000000-0000-0000-0000-000000000000',
   now(), crypt('Expiry!23456789', gen_salt('bf')),
   '', '', '', '', '', '', ''),
  ('bbbbbbbb-0000-4000-8000-000000000002',
   'zz-test-expiry-cr@example.test',
   '{"display_name":"exp_cr"}'::jsonb,
   'authenticated', 'authenticated', now(), now(),
   '00000000-0000-0000-0000-000000000000',
   now(), crypt('Expiry!23456789', gen_salt('bf')),
   '', '', '', '', '', '', ''),
  ('bbbbbbbb-0000-4000-8000-000000000003',
   'zz-test-expiry-other@example.test',
   '{"display_name":"exp_other"}'::jsonb,
   'authenticated', 'authenticated', now(), now(),
   '00000000-0000-0000-0000-000000000000',
   now(), crypt('Expiry!23456789', gen_salt('bf')),
   '', '', '', '', '', '', '')
on conflict (id) do update
  set encrypted_password = crypt('Expiry!23456789', gen_salt('bf')),
      email_confirmed_at = now(),
      confirmation_token = '',
      recovery_token = '',
      email_change_token_new = '',
      email_change_token_current = '',
      email_change = '',
      phone_change = '',
      updated_at = now();

insert into auth.identities (
  id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
) values
  (gen_random_uuid(), 'bbbbbbbb-0000-4000-8000-000000000001',
   'bbbbbbbb-0000-4000-8000-000000000001',
   '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","email":"zz-test-expiry-student@example.test"}'::jsonb,
   'email', now(), now(), now()),
  (gen_random_uuid(), 'bbbbbbbb-0000-4000-8000-000000000002',
   'bbbbbbbb-0000-4000-8000-000000000002',
   '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","email":"zz-test-expiry-cr@example.test"}'::jsonb,
   'email', now(), now(), now()),
  (gen_random_uuid(), 'bbbbbbbb-0000-4000-8000-000000000003',
   'bbbbbbbb-0000-4000-8000-000000000003',
   '{"sub":"bbbbbbbb-0000-4000-8000-000000000003","email":"zz-test-expiry-other@example.test"}'::jsonb,
   'email', now(), now(), now())
on conflict do nothing;

update auth.users
   set raw_app_meta_data = '{"provider":"email","providers":["email"]}'::jsonb
 where id in (
   'bbbbbbbb-0000-4000-8000-000000000001',
   'bbbbbbbb-0000-4000-8000-000000000002',
   'bbbbbbbb-0000-4000-8000-000000000003'
 );

insert into public.profiles (id, display_name)
values
  ('bbbbbbbb-0000-4000-8000-000000000001', 'exp_student'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'exp_cr'),
  ('bbbbbbbb-0000-4000-8000-000000000003', 'exp_other')
on conflict (id) do update set display_name = excluded.display_name;

-- ------------------------------------------------------------ student profiles
-- ------------------------------------------------------- test institute
-- The test class lives in its own institute so a stray update can never be
-- shown to a real student of the real institute.
insert into public.institutes (id, name, division, is_government)
values ('zz-test-expiry', 'ZZ Test Institute', 'Rajshahi', false)
on conflict (id) do update set name = excluded.name;

-- A dedicated test department cannot collide with a real class.
insert into public.student_profiles (
  user_id, institute_id, department, semester, "group", shift, reminder_enabled
) values
  ('bbbbbbbb-0000-4000-8000-000000000001', 'zz-test-expiry', 'Expiry Test Department', 6, 'A', '1', false),
  ('bbbbbbbb-0000-4000-8000-000000000003', 'zz-test-expiry', 'Other Test Department', 6, 'A', '1', false)
on conflict (user_id) do update
  set institute_id = excluded.institute_id,
      department = excluded.department,
      semester = excluded.semester,
      "group" = excluded."group",
      shift = excluded.shift;

-- ------------------------------------------------------------------------- CR
insert into public.class_representatives (
  email, institute_id, department, semester, shift, created_by
) values (
  'zz-test-expiry-cr@example.test', 'zz-test-expiry', 'Expiry Test Department', 6, 1,
  'bbbbbbbb-0000-4000-8000-000000000002'
)
on conflict (email, institute_id, department, semester, shift) do nothing;

-- -------------------------------------------------------------------- updates
-- Three updates of the test class: yesterday, today and tomorrow (Dhaka).
-- The trigger fills expires_at, so only the event_date is given here.
insert into public.class_updates (
  institute_id, department, semester, shift, type, event_date, title, body, urgent, created_by
) values
  ('zz-test-expiry', 'Expiry Test Department', 6, 1, 'general',
   ((now() at time zone 'Asia/Dhaka')::date - 1), 'Expiry yesterday', 'should be hidden', false,
   'bbbbbbbb-0000-4000-8000-000000000002'),
  ('zz-test-expiry', 'Expiry Test Department', 6, 1, 'class_test',
   (now() at time zone 'Asia/Dhaka')::date, 'Expiry today', 'should be visible', false,
   'bbbbbbbb-0000-4000-8000-000000000002'),
  ('zz-test-expiry', 'Expiry Test Department', 6, 1, 'general',
   ((now() at time zone 'Asia/Dhaka')::date + 1), 'Expiry tomorrow', 'should be visible', false,
   'bbbbbbbb-0000-4000-8000-000000000002')
;

select 'expiry test rows ready' as status,
       count(*)::text as updates
  from public.class_updates
 where department = 'Expiry Test Department';
