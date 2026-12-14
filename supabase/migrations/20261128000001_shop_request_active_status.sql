-- Fix: purchase-request triggers still used the legacy 'available' product status.
--
-- Migration 20261127000003_shop_full_usability.sql migrated shop_products.status from
-- ('available','reserved','sold','removed') to ('active','reserved','sold','hidden') and
-- rewrote the counter triggers. It did NOT rewrite the purchase-request triggers, so
-- public.purchase_request_guard() still rejected every request with
--   'Product is not available'
-- whenever the product status was 'active' — i.e. "Request to Buy" was broken for every
-- normally-listed product, and the seller could only be asked after the item had
-- already been reserved by hand.
--
-- This migration replaces both affected trigger functions with 'active'-aware versions.
-- It changes no schema, no column and no RLS policy - only the two function bodies.

-- ---------------------------------------------------------------------------
-- 1. Guard: allow a request when the product is 'active' or 'reserved'.
-- ---------------------------------------------------------------------------
create or replace function public.purchase_request_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare prod public.shop_products; n integer;
begin
  if tg_op = 'INSERT' then
    select * into prod from public.shop_products where id = new.product_id;
    if not found then raise exception 'Product not found'; end if;
    new.seller_id := prod.seller_id;
    if new.buyer_id = auth.uid() and new.buyer_id = new.seller_id then
      raise exception 'Cannot request your own product';
    end if;
    if prod.status not in ('active', 'reserved') then
      raise exception 'Product is not available';
    end if;
    if new.quantity is null or new.quantity < 1 or new.quantity > prod.quantity then
      raise exception 'Invalid quantity';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('buyer_req:' || auth.uid(), 0));
    select count(*) into n from public.purchase_requests
    where buyer_id = auth.uid() and status = 'pending';
    if n >= 5 then raise exception 'Max 5 pending requests'; end if;
  else
    if new.product_id <> old.product_id or new.buyer_id <> old.buyer_id
      or new.seller_id <> old.seller_id or new.created_at <> old.created_at then
      raise exception 'Request identity cannot be changed';
    end if;

    if new.status = 'accepted' and old.status = 'pending' then
      perform pg_advisory_xact_lock(hashtextextended('request_accept:' || new.product_id, 0));
      if exists (
        select 1 from public.purchase_requests
        where product_id = new.product_id and status = 'accepted' and id <> new.id
      ) then
        raise exception 'Another request is already accepted for this product';
      end if;
      if (select quantity from public.shop_products where id = new.product_id) < new.quantity then
        raise exception 'Not enough stock to accept this request';
      end if;
    end if;

    if new.status <> old.status then
      if public.is_super_admin() or public.is_institute_admin(
        (select institute_id from public.shop_products where id = new.product_id)
      ) then
        null;
      elsif auth.uid() = new.buyer_id then
        if not (old.status = 'pending' and new.status = 'cancelled') then
          raise exception 'Buyer can only cancel a pending request';
        end if;
      elsif auth.uid() = new.seller_id then
        if not (
          (old.status = 'pending' and new.status in ('accepted', 'rejected'))
          or (old.status = 'accepted' and new.status = 'completed')
        ) then
          raise exception 'Invalid seller status change';
        end if;
      else
        raise exception 'Not allowed';
      end if;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Effects: on accept, mark the product 'reserved' (not the legacy
--    'available'), and on complete, mark it 'sold'.
--    Mirrors the counter triggers from 20261127000003_shop_full_usability.sql.
-- ---------------------------------------------------------------------------
create or replace function public.purchase_request_effects()
returns trigger language plpgsql security definer set search_path = public as $$
declare prod public.shop_products; title text;
begin
  select * into prod from public.shop_products where id = new.product_id;
  if not found then return new; end if;

  if new.status = 'accepted' and old.status = 'pending' then
    update public.shop_products
      set status = 'reserved'
    where id = new.product_id
      and status = 'active'
      and not exists (
        select 1 from public.purchase_requests r
        where r.product_id = new.product_id and r.status = 'accepted' and r.id <> new.id
      );
  end if;

  if new.status = 'completed' and old.status = 'accepted' then
    update public.shop_products
      set status = 'sold',
          sold_at = now(),
          quantity = greatest(quantity - new.quantity, 0)
    where id = new.product_id;
  end if;

  title := case new.status
    when 'accepted' then 'Request accepted / অনুরোধ গৃহীত'
    when 'rejected' then 'Request rejected / প্রত্যাখ্যাত'
    when 'cancelled' then 'Request cancelled / বাতিল'
    else 'Order completed / অর্ডার সম্পন্ন'
  end;

  perform public.shop_notify(new.buyer_id, 'REQUEST_' || upper(new.status), title,
    left(prod.title, 80) || ' — meet on campus, pay in person.');
  perform public.shop_notify(new.seller_id, 'REQUEST_' || upper(new.status), title,
    left(prod.title, 80) || ' — meet on campus, pay in person.');
  return new;
end;
$$;

notify pgrst, 'reload schema';
