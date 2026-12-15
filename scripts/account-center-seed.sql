-- Live proof for Task 2 (Account Center RLS).
--
-- Creates two throw-away accounts inside the dedicated `zz-test-expiry`
-- institute so the owner-only policies on `user_settings`, `profiles` and the
-- `avatars` bucket can be exercised over PostgREST with a real JWT. The CLI
-- connects as a role that bypasses RLS, so the API is the only honest test.
--
-- Everything it creates is removed again by scripts/account-center-cleanup.sql.
--
-- Apply with:
--   SUPABASE_PROJECT_ID=<ref> supabase db query --remote --yes --file scripts/account-center-seed.sql

insert into auth.users (
  id, email, raw_user_meta_data, aud, role, created_at, updated_at, instance_id,
  email_confirmed_at, encrypted_password,
  confirmation_token, recovery_token, email_change_token_new,
  email_change_token_current, email_change, phone_change, reauthentication_token
) values
  ('cccccccc-0000-4000-8000-000000000001',
   'zz-test-account-owner@example.test',
   '{"display_name":"acct_owner"}'::jsonb,
   'authenticated', 'authenticated', now(), now(),
   '00000000-0000-0000-0000-000000000000',
   now(), crypt('Expiry!23456789', gen_salt('bf')),
   '', '', '', '', '', '', ''),
  ('cccccccc-0000-4000-8000-000000000002',
   'zz-test-account-other@example.test',
   '{"display_name":"acct_other"}'::jsonb,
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
  (gen_random_uuid(), 'cccccccc-0000-4000-8000-000000000001',
   'cccccccc-0000-4000-8000-000000000001',
   '{"sub":"cccccccc-0000-4000-8000-000000000001","email":"zz-test-account-owner@example.test"}'::jsonb,
   'email', now(), now(), now()),
  (gen_random_uuid(), 'cccccccc-0000-4000-8000-000000000002',
   'cccccccc-0000-4000-8000-000000000002',
   '{"sub":"cccccccc-0000-4000-8000-000000000002","email":"zz-test-account-other@example.test"}'::jsonb,
   'email', now(), now(), now())
on conflict do nothing;

update auth.users
   set raw_app_meta_data = '{"provider":"email","providers":["email"]}'::jsonb
 where id in (
   'cccccccc-0000-4000-8000-000000000001',
   'cccccccc-0000-4000-8000-000000000002'
 );

insert into public.profiles (id, display_name)
values
  ('cccccccc-0000-4000-8000-000000000001', 'acct_owner'),
  ('cccccccc-0000-4000-8000-000000000002', 'acct_other')
on conflict (id) do update set display_name = excluded.display_name;

-- Each account gets a settings row, as the signup trigger would create.
insert into public.user_settings (id, language, theme)
values
  ('cccccccc-0000-4000-8000-000000000001', 'en', 'system'),
  ('cccccccc-0000-4000-8000-000000000002', 'en', 'system')
on conflict (id) do nothing;

select 'account test rows ready' as status,
       (select count(*)::text from public.user_settings
         where id in ('cccccccc-0000-4000-8000-000000000001',
                      'cccccccc-0000-4000-8000-000000000002')) as settings_rows;
