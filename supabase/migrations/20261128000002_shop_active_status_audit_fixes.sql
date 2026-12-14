-- Fix: two more places still used the legacy 'available' product status after
-- migration 20261127000003_shop_full_usability.sql renamed the status set to
-- ('active','reserved','sold','hidden').
--
--   1. public.shop_increment_views(uuid) - the view counter only fired for
--      status = 'available', so views never incremented on normally-listed
--      ('active') products. Every product page load silently did nothing.
--
--   2. policy "shop reports insert" on public.shop_reports - the with-check
--      required the reported product to be 'available', so reporting a live
--      listing was rejected by RLS (insert policy violation).
--
-- The earlier fix (20261128000001_shop_request_active_status.sql) covered the
-- purchase-request triggers; this migration closes the remaining two gaps.
-- No schema, column or status-value changes - only the function body and the
-- policy predicate.

-- ---------------------------------------------------------------------------
-- 1. View counter: count views for 'active' and 'reserved' listings.
-- ---------------------------------------------------------------------------
create or replace function public.shop_increment_views(p_product uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then return; end if;
  update public.shop_products
  set views = views + 1
  where id = p_product and status in ('active', 'reserved');
end;
$$;

revoke all on function public.shop_increment_views(uuid) from public, anon;
grant execute on function public.shop_increment_views(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Report policy: allow reporting 'active' and 'reserved' listings.
-- ---------------------------------------------------------------------------
drop policy if exists "shop reports insert" on public.shop_reports;
create policy "shop reports insert" on public.shop_reports for insert to authenticated
  with check (
    reporter_id = auth.uid()
    and exists (
      select 1 from public.shop_products p
      where p.id = product_id
        and p.seller_id <> auth.uid()
        and p.status in ('active', 'reserved')
    )
  );

notify pgrst, 'reload schema';
