-- Removes everything the browser journey test created, and then the two
-- journey test accounts themselves.
--
-- The journey creates listings, purchase requests and reports under the test
-- accounts. The script deletes them by account id, so it can never touch a
-- real user's rows.
--
-- Apply with:
--   SUPABASE_PROJECT_ID=<ref> supabase db query --remote --yes --file scripts/journey-cleanup.sql
--
-- Pass `--keep-accounts` (i.e. comment out the final block) to keep the
-- accounts for a local re-run; the CI workflow uses this script as-is so the
-- project is left exactly as it was found.

-- Journey rows first (they reference the accounts).
delete from public.shop_reports
 where reporter_id in (
   'aaaaaaaa-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000002'
 )
    or product_id in (
   select id from public.shop_products
    where seller_id in (
      'aaaaaaaa-0000-4000-8000-000000000001',
      'aaaaaaaa-0000-4000-8000-000000000002'
    )
 );

delete from public.purchase_requests
 where buyer_id in (
   'aaaaaaaa-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000002'
 )
    or seller_id in (
   'aaaaaaaa-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000002'
 );

delete from public.shop_products
 where seller_id in (
   'aaaaaaaa-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000002'
 );

-- Then the accounts themselves.
delete from public.profiles
 where id in (
   'aaaaaaaa-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000002'
 );

delete from public.student_profiles
 where user_id in (
   'aaaaaaaa-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000002'
 );

delete from auth.identities
 where user_id in (
   'aaaaaaaa-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000002'
 );

delete from auth.users
 where id in (
   'aaaaaaaa-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000002'
 );

-- The test institute goes last, once nothing points at it any more.
delete from public.institutes where id = 'zz-test-journey';

select 'journey data removed' as status,
       (select count(*) from public.shop_products
         where seller_id in (
           'aaaaaaaa-0000-4000-8000-000000000001',
           'aaaaaaaa-0000-4000-8000-000000000002'))::text as products_left,
       (select count(*) from auth.users
         where id in (
           'aaaaaaaa-0000-4000-8000-000000000001',
           'aaaaaaaa-0000-4000-8000-000000000002'))::text as accounts_left;
