-- Kode pelacakan pesanan (mis. TK-7K3P9Q) untuk halaman /lacak.
-- Nullable agar pesanan lama tetap valid; unik jika sudah terisi.

alter table public.orders
  add column if not exists tracking_code text;

create unique index if not exists orders_tracking_code_key
  on public.orders (tracking_code)
  where tracking_code is not null;

notify pgrst, 'reload schema';
