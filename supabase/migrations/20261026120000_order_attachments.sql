-- Lampiran pesanan.
-- Metadata disimpan bersama pesanan; file fisik ada di Supabase Storage
-- (bucket privat) atau .data/attachments pada mode lokal.

alter table public.orders
  add column if not exists attachments jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'orders_attachments_is_array'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_attachments_is_array
      check (jsonb_typeof(attachments) = 'array');
  end if;
end;
$$;

-- Bucket privat. Akses hanya lewat service role di server; tidak ada policy
-- publik yang dibuat. File diunduh lewat route admin yang memeriksa sesi.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'order-attachments',
  'order-attachments',
  false,
  4194304,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic',
    'image/heif'
  ]::text[]
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

notify pgrst, 'reload schema';
