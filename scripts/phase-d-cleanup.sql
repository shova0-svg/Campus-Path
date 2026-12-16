-- Cleanup for scripts/phase-d-journey.mjs.
--
-- The journey posts one class update through the CR page and then soft-deletes
-- it through the same page. A soft-deleted row is invisible to students but
-- still stored, so the journey removes its own row here.
--
-- The delete is scoped to the journey's own title, so it can never touch a
-- real update.

delete from public.class_updates
where title = 'Audit journey check-in';
