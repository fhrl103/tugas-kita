-- Rincian harga pesanan: harga paket + biaya halaman + biaya kilat.
--
-- Kolom ini sengaja nullable. Pesanan yang dibuat sebelum fitur ini tidak
-- punya rincian, dan harganya tetap dibaca dari kolom `price` supaya nominal
-- pesanan lama tidak berubah saat aturan harga katalog diperbarui.

alter table public.orders
  add column if not exists pricing jsonb;

-- Pembaca angka yang aman untuk check constraint. PostgreSQL tidak menjamin
-- urutan evaluasi subekspresi, jadi casting `->>` langsung bisa berjalan
-- sebelum pemeriksaan regex dan membuat seluruh INSERT gagal. CASE dijamin
-- dievaluasi sesuai urutannya.
create or replace function public.pricing_amount(
  p_pricing jsonb,
  p_key text
)
returns bigint
language sql
immutable
parallel safe
set search_path = public, pg_temp
as $$
  select case
    when (p_pricing ->> p_key) ~ '^[0-9]+$'
    then (p_pricing ->> p_key)::bigint
  end;
$$;

revoke all on function public.pricing_amount(jsonb, text) from public;
revoke all on function public.pricing_amount(jsonb, text) from anon;
revoke all on function public.pricing_amount(jsonb, text) from authenticated;
grant execute on function public.pricing_amount(jsonb, text) to service_role;

-- Jaminan di level database: rincian harus lengkap, totalnya sama dengan
-- jumlah komponennya, dan sama dengan kolom price. Dengan begitu tidak ada
-- dua angka berbeda yang bisa tampil ke client maupun admin.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'orders_pricing_consistent'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_pricing_consistent
      check (
        pricing is null
        or (
          jsonb_typeof(pricing) = 'object'
          and public.pricing_amount(pricing, 'base_price') is not null
          and public.pricing_amount(pricing, 'page_surcharge') is not null
          and public.pricing_amount(pricing, 'rush_surcharge') is not null
          and public.pricing_amount(pricing, 'total') is not null
          and (
            (pricing->>'pages') is null
            or (pricing->>'pages') ~ '^[1-9][0-9]*$'
          )
          and (pricing->>'rush') in ('true', 'false')
          and public.pricing_amount(pricing, 'total')
            = public.pricing_amount(pricing, 'base_price')
            + public.pricing_amount(pricing, 'page_surcharge')
            + public.pricing_amount(pricing, 'rush_surcharge')
          and public.pricing_amount(pricing, 'total') = price
        )
      );
  end if;
end;
$$;

notify pgrst, 'reload schema';
