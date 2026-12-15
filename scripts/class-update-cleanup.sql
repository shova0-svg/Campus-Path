-- Removes everything scripts/class-update-seed.sql created.
--
-- Every delete is scoped to the fixed test ids, so it can never touch a real
-- user's rows.
--
-- Apply with:
--   SUPABASE_PROJECT_ID=<ref> supabase db query --remote --yes --file scripts/class-update-cleanup.sql

delete from public.class_updates
 where department in ('Expiry Test Department', 'Other Test Department')
    or created_by in (
      'bbbbbbbb-0000-4000-8000-000000000001',
      'bbbbbbbb-0000-4000-8000-000000000002',
      'bbbbbbbb-0000-4000-8000-000000000003'
    );

delete from public.class_representatives
 where email = 'zz-test-expiry-cr@example.test';

delete from public.student_profiles
 where user_id in (
   'bbbbbbbb-0000-4000-8000-000000000001',
   'bbbbbbbb-0000-4000-8000-000000000003'
 );

delete from auth.identities
 where user_id in (
   'bbbbbbbb-0000-4000-8000-000000000001',
   'bbbbbbbb-0000-4000-8000-000000000002',
   'bbbbbbbb-0000-4000-8000-000000000003'
 );

delete from auth.sessions
 where user_id in (
   'bbbbbbbb-0000-4000-8000-000000000001',
   'bbbbbbbb-0000-4000-8000-000000000002',
   'bbbbbbbb-0000-4000-8000-000000000003'
 );

delete from public.profiles
 where id in (
   'bbbbbbbb-0000-4000-8000-000000000001',
   'bbbbbbbb-0000-4000-8000-000000000002',
   'bbbbbbbb-0000-4000-8000-000000000003'
 );

delete from auth.users
 where id in (
   'bbbbbbbb-0000-4000-8000-000000000001',
   'bbbbbbbb-0000-4000-8000-000000000002',
   'bbbbbbbb-0000-4000-8000-000000000003'
 );

-- The test institute goes last, once nothing points at it any more.
delete from public.institutes where id = 'zz-test-expiry';

select 'expiry test data removed' as status,
       (select count(*) from public.class_updates
         where created_by in ('bbbbbbbb-0000-4000-8000-000000000001',
                              'bbbbbbbb-0000-4000-8000-000000000002',
                              'bbbbbbbb-0000-4000-8000-000000000003'))::text as updates_left,
       (select count(*) from auth.users
         where id in ('bbbbbbbb-0000-4000-8000-000000000001',
                      'bbbbbbbb-0000-4000-8000-000000000002',
                      'bbbbbbbb-0000-4000-8000-000000000003'))::text as accounts_left,
       (select count(*) from public.institutes
         where id = 'zz-test-expiry')::text as institutes_left;
