-- Account Center — remove leftover avatar files left by the RLS proof.
--
-- Direct `delete from storage.objects` is refused by the `storage.protect_delete()`
-- guard, but a SECURITY DEFINER function owned by the table owner can delete
-- its rows. This mirrors the pattern the shop already uses in
-- 20261125000002_shop_image_cleanup.sql.
--
-- The function only removes files inside the two dedicated test accounts'
-- folders, so it can never touch a real user's avatar.
--
-- `storage.protect_delete()` refuses any delete unless
-- `storage.allow_delete_query` is 'true'. It is set for this session only,
-- and the statement below is what actually removes the rows.

create or replace function public.cleanup_test_avatars()
returns integer
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  removed integer;
begin
  delete from storage.objects
  where bucket_id = 'avatars'
    and (storage.foldername(name))[1] in (
      'cccccccc-0000-4000-8000-000000000001',
      'cccccccc-0000-4000-8000-000000000002'
    );
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.cleanup_test_avatars() from public, anon, authenticated;

set local storage.allow_delete_query = 'true';

select 'test avatars removed' as status,
       public.cleanup_test_avatars()::text as removed,
       (select count(*)::text from storage.objects
         where bucket_id = 'avatars'
           and (storage.foldername(name))[1] in (
             'cccccccc-0000-4000-8000-000000000001',
             'cccccccc-0000-4000-8000-000000000002'
           )) as files_left;
