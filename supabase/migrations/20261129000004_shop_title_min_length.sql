-- Shop listings: require a title of at least 3 characters.
--
-- The client has always said "Title 3-100 characters" (src/lib/shop.ts), but
-- the database only enforced `char_length(title) >= 1`, so a one or two
-- character title could be stored. Every other CHECK constraint on this table
-- is a client mirror, so the two must agree.
--
-- The existing rows are checked before the constraint is added, so the
-- migration cannot fail on data that is already there. If a row is too short
-- it is left alone and reported instead of being deleted.

-- 1) Report any row that the new constraint would reject.
do $$
declare
  offenders text;
begin
  select string_agg(id::text || ' (' || title || ')', ', ')
    into offenders
    from public.shop_products
   where char_length(btrim(title)) < 3;

  if offenders is not null then
    raise warning 'shop_products rows with a title shorter than 3 characters: %', offenders;
  else
    raise notice 'all shop_products titles are at least 3 characters';
  end if;
end $$;

-- 2) Replace the CHECK constraint with the 3 character minimum.
alter table public.shop_products
  drop constraint if exists shop_products_title_check;

alter table public.shop_products
  add constraint shop_products_title_check
  check (char_length(btrim(title)) >= 3 and char_length(btrim(title)) <= 100);
