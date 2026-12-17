-- Owner-only deletion of finished or abandoned website orders.
--
-- FOR REVIEW. Not applied to any database.
--
-- Checked against the live schema (read-only catalog queries, 2026-12-18):
--   * Only order_items and order_status_history reference orders, both
--     ON DELETE CASCADE. Deleting order_items explicitly, then the order, also
--     removes its history.
--   * orders.status allows pending_payment, paid, preparing, ready_for_delivery,
--     out_for_delivery, delivered, cancelled. There is no "collected" status: a
--     picked-up order is `delivered`.
--   * Owners are admin_users rows with role 'owner', matched on the JWT email,
--     as the existing "Owners update admin_users" policy does.
--   * website_create_order and website_cancel_order are not installed live, so
--     live orders hold no stock reservations yet. The checkout code reserves
--     stock once website_create_order is installed; see the unpaid branch below.
--
-- Deleting is permanent. Before deleting, the function writes one
-- order_deletions row: amounts, payment fields, line items and status history,
-- and who deleted it. It deliberately leaves out the customer's name, phone,
-- email and address.
begin;

create table if not exists public.order_deletions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null,
  order_number text not null,
  status text not null,
  payment_status text,
  payment_method text,
  payment_reference text,
  subtotal integer not null,
  delivery_fee integer not null,
  discount_total integer not null,
  total integer not null,
  delivery_method text not null,
  order_created_at timestamptz not null,
  paid_at timestamptz,
  items jsonb not null,
  history jsonb not null,
  deleted_by_email text not null,
  deleted_at timestamptz not null default now()
);
alter table public.order_deletions enable row level security;
revoke all on public.order_deletions from public, anon, authenticated;
grant select on public.order_deletions to authenticated;

drop policy if exists "Owners read order deletions" on public.order_deletions;
create policy "Owners read order deletions"
on public.order_deletions for select to authenticated
using (
  exists (
    select 1 from public.admin_users
    where email = (select auth.jwt() ->> 'email') and role = 'owner'
  )
);

-- Mirrors orderDeleteEligibility() in lib/order-deletion.ts.
create or replace function public.admin_order_deletable(
  p_status text, p_payment_status text, p_created_at timestamptz, p_now timestamptz
) returns boolean language sql immutable set search_path = '' as $$
  select p_status in ('delivered', 'cancelled')
    or (
      p_status = 'pending_payment'
      and p_payment_status is distinct from 'paid'
      and p_created_at <= p_now - interval '48 hours'
    );
$$;
revoke all on function public.admin_order_deletable(text, text, timestamptz, timestamptz) from public, anon, authenticated;

-- The parameter is named order_id as specified, so column references below
-- are qualified to keep them apart from it.
create or replace function public.admin_delete_order(order_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor text := nullif(btrim(coalesce((select auth.jwt() ->> 'email'), '')), '');
  saved public.orders%rowtype;
  reserved boolean := false;
begin
  if actor is null or not exists (
    select 1 from public.admin_users au where au.email = actor and au.role = 'owner'
  ) then
    raise exception 'admin_delete_owner_required' using errcode = '42501';
  end if;

  select * into saved from public.orders o where o.id = admin_delete_order.order_id for update;
  if not found then raise exception 'admin_delete_order_not_found' using errcode = 'P0002'; end if;

  if not public.admin_order_deletable(saved.status, saved.payment_status, saved.created_at, now()) then
    raise exception 'admin_delete_order_active' using errcode = '23514',
      detail = format('status=%s payment_status=%s', saved.status, saved.payment_status);
  end if;

  -- An unpaid order may still hold stock reserved at checkout. Release it the
  -- same way a cancellation does before the order disappears; refuse if the
  -- reservation exists but nothing here can release it.
  if saved.status = 'pending_payment' then
    if to_regprocedure('public.website_cancel_order(uuid,text,text,text)') is not null then
      perform public.website_cancel_order(saved.id, actor, 'owner', 'Unpaid for 48 hours; deleted');
      select * into saved from public.orders o where o.id = saved.id;
    elsif to_regclass('public.stock_movements') is not null and exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'orders' and column_name = 'website_request_id'
    ) then
      execute $q$
        select exists (
          select 1 from public.stock_movements m join public.orders o on o.website_request_id = m.reference_uuid
          where o.id = $1 and m.reason = 'website_order' and m.delta < 0
        ) and not exists (
          select 1 from public.stock_movements m join public.orders o on o.website_request_id = m.reference_uuid
          where o.id = $1 and m.reason = 'website_order_cancelled'
        )
      $q$ into reserved using saved.id;
      if reserved then
        raise exception 'admin_delete_reserved_stock' using errcode = '23514';
      end if;
    end if;
  end if;

  insert into public.order_deletions (
    order_id, order_number, status, payment_status, payment_method, payment_reference,
    subtotal, delivery_fee, discount_total, total, delivery_method, order_created_at, paid_at,
    items, history, deleted_by_email
  ) values (
    saved.id, saved.order_number, saved.status, saved.payment_status, saved.payment_method, saved.payment_reference,
    saved.subtotal, saved.delivery_fee, saved.discount_total, saved.total, saved.delivery_method, saved.created_at, saved.paid_at,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'product_id', i.product_id, 'product_name', i.product_name, 'color_name', i.color_name,
        'unit_price', i.unit_price, 'quantity', i.quantity, 'line_total', i.line_total
      ) order by i.id)
      from public.order_items i where i.order_id = saved.id
    ), '[]'::jsonb),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'from_status', h.from_status, 'to_status', h.to_status,
        'changed_by_email', h.changed_by_email, 'note', h.note, 'created_at', h.created_at
      ) order by h.created_at)
      from public.order_status_history h where h.order_id = saved.id
    ), '[]'::jsonb),
    actor
  );

  delete from public.order_items i where i.order_id = saved.id;
  delete from public.orders o where o.id = saved.id;
end;
$$;
revoke all on function public.admin_delete_order(uuid) from public, anon;
grant execute on function public.admin_delete_order(uuid) to authenticated;

commit;
