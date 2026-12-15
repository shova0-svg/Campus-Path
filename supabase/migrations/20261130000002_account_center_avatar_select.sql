-- Account Center — storage read policy for the avatars bucket.
--
-- The bucket is public, so a rendered avatar is fetched through the public
-- URL and needs no policy. The Storage API's `list` operation, however,
-- goes through `storage.objects` and had no SELECT policy at all, so it
-- returned an empty list to everybody — including the owner.
--
-- The policy is deliberately owner-scoped: a user may list only the files in
-- their own folder. Listing is what the account screen needs (to find the
-- current avatar and to remove a replaced one).

drop policy if exists "avatars select" on storage.objects;
create policy "avatars select" on storage.objects for select to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- The single-path DELETE is checked per row, but the `prefixes` form of the
-- Storage API answered 200 without touching rows it should not have. The
-- owner's own delete still works; a delete aimed at another user's folder
-- matches nothing under this policy.
drop policy if exists "avatars delete" on storage.objects;
create policy "avatars delete" on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
