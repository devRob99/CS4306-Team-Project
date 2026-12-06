-- Yard Sail database functions
--
-- Postgres functions that exist in Supabase, called from the app with
-- supabase.rpc(). Run in the Supabase SQL Editor. Safe to re-run
-- ("create or replace").
--
-- If you change a function in the dashboard, update this file in the same PR.


-- ---------------------------------------------------------------------------
-- create_sale_with_items: inserts a sale and its items in ONE transaction.
-- If any insert fails, both are rolled back, so a sale is never saved
-- without its items. Returns the new sale's id.
-- Called from: src/app/create/actions.js (createSale)
-- ---------------------------------------------------------------------------
create or replace function public.create_sale_with_items(
p_title       text,
p_address     text,
p_sale_date   date,
p_start_time  time,
p_end_time    time,
p_description text,
p_tags        text[],
p_latitude    double precision,
p_longitude   double precision,
p_items       text[]
)
returns uuid

language plpgsql
as $$
declare
new_sale_id uuid;
begin

insert into public.sales (title, address, sale_date, start_time, end_time, description, tags, latitude, longitude)
values (p_title, p_address, p_sale_date, p_start_time, p_end_time, p_description, p_tags, p_latitude, p_longitude)
    returning id into new_sale_id;

insert into public.sale_items (sale_id, name)
select new_sale_id, unnest(p_items);

return new_sale_id;
end;
$$;
