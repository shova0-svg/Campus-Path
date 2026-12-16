-- Let a CR (or an admin) soft-delete a class update.
--
-- Root cause
-- ----------
-- The read policy gated the WHOLE policy on `deleted_at is null`:
--
--   create policy "class updates read" on public.class_updates for select to authenticated
--     using (
--       deleted_at is null and (
--         (public.is_student_of(...) and (expires_at is null or expires_at > now()))
--         or public.is_cr_of(...)
--         or public.is_institute_admin(institute_id)
--         or public.is_super_admin()
--       )
--     );
--
-- `deleted_at is null` sat OUTSIDE the OR, so it applied to every branch. When a
-- CR set `deleted_at`, the row stopped satisfying the SELECT policy, and
-- Postgres refused the UPDATE ("new row violates row-level security policy").
-- Every other column could still be updated — only the soft delete was
-- blocked — which is why posting and editing worked while Delete always
-- failed with a 403.
--
-- Fix
-- ---
-- Move `deleted_at is null` inside the STUDENT branch only. A student must not
-- see a deleted update, but the CR of that class, an institute admin and a
-- super admin keep full access to their own rows — which is what the CR
-- page's "Past updates" section and the delete action need.
--
-- The UPDATE policy is unchanged: it already allowed the CR/admin to write
-- the row; it was the table-level SELECT visibility check that rejected it.

drop policy if exists "class updates read" on public.class_updates;
create policy "class updates read" on public.class_updates for select to authenticated
  using (
    (
      public.is_student_of(institute_id, department, semester, shift)
      and deleted_at is null
      and (expires_at is null or expires_at > now())
    )
    or public.is_cr_of(institute_id, department, semester, shift)
    or public.is_institute_admin(institute_id)
    or public.is_super_admin()
  );
