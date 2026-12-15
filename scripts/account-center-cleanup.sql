-- Live proof for Task 2 (Account Center RLS) — cleanup.
--
-- Removes everything scripts/account-center-seed.sql created. The settings
-- rows and profiles go with the auth users (cascade); the avatar files are
-- removed from storage first so no object is left behind.
--
-- Apply with:
--   SUPABASE_PROJECT_ID=<ref> supabase db query --remote --yes --file scripts/account-center-cleanup.sql

-- Avatar files are removed through the Storage API, not with SQL: the
-- `storage.protect_delete()` guard blocks direct deletes from
-- `storage.objects`. Run scripts/account-center-storage-cleanup.mjs first.

delete from public.user_settings
 where id in (
   'cccccccc-0000-4000-8000-000000000001',
   'cccccccc-0000-4000-8000-000000000002'
 );

delete from public.profiles
 where id in (
   'cccccccc-0000-4000-8000-000000000001',
   'cccccccc-0000-4000-8000-000000000002'
 );

delete from auth.identities
 where user_id in (
   'cccccccc-0000-4000-8000-000000000001',
   'cccccccc-0000-4000-8000-000000000002'
 );

delete from auth.sessions
 where user_id in (
   'cccccccc-0000-4000-8000-000000000001',
   'cccccccc-0000-4000-8000-000000000002'
 );

delete from auth.users
 where id in (
   'cccccccc-0000-4000-8000-000000000001',
   'cccccccc-0000-4000-8000-000000000002'
 );

select 'account test rows removed' as status,
       (select count(*)::text from auth.users
         where id in ('cccccccc-0000-4000-8000-000000000001',
                      'cccccccc-0000-4000-8000-000000000002')) as users_left,
       (select count(*)::text from storage.objects
         where bucket_id = 'avatars'
           and (storage.foldername(name))[1] in (
             'cccccccc-0000-4000-8000-000000000001',
             'cccccccc-0000-4000-8000-000000000002'
           )) as avatar_files_left;
