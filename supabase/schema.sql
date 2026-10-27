-- Skema database TugasKita untuk Supabase.
-- Jalankan di Supabase SQL Editor (atau via CLI) sekali saja.

create extension if not exists "pgcrypto";

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  package_id text not null check (package_id in ('hemat', 'standar', 'plus', 'ppt')),
  title text not null,
  deadline date not null,
  client_name text not null default '',
  client_contact text not null,
  instructions text not null default '',
  sources text not null default '',
  length text not null default '',
  notes text not null default '',
  price integer not null,
  status text not null default 'baru',
  revisions_quota integer not null default 1,
  revisions_used integer not null default 0,
  payment_confirmed_at timestamptz,
  half_sent_at timestamptz,
  history jsonb not null default '[]'::jsonb,
  tracking_code text,
  attachments jsonb not null default '[]'::jsonb,
  pricing jsonb
);

alter table public.orders
  add column if not exists attachments jsonb not null default '[]'::jsonb;

-- Rincian harga (harga paket + biaya halaman + biaya kilat) saat pesanan
-- dibuat. Nullable: pesanan lama tetap memakai kolom price saja.
alter table public.orders
  add column if not exists pricing jsonb;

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

-- Pembaca angka yang aman untuk check constraint: PostgreSQL tidak menjamin
-- urutan evaluasi subekspresi, jadi casting langsung bisa berjalan sebelum
-- pemeriksaan regex. CASE dijamin dievaluasi sesuai urutannya.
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

create unique index if not exists orders_tracking_code_key
  on public.orders (tracking_code)
  where tracking_code is not null;

create index if not exists orders_status_idx on public.orders (status);
create index if not exists orders_created_at_idx on public.orders (created_at desc);

-- Akses hanya lewat service role (server). RLS aktif tanpa policy publik.
alter table public.orders enable row level security;

-- Rate limit (login & pembuatan pesanan).
create table if not exists public.rate_limits (
  key text primary key,
  count integer not null default 0,
  window_start timestamptz not null default now()
);

alter table public.rate_limits enable row level security;

create or replace function public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns table (
  allowed boolean,
  remaining integer,
  retry_after_seconds integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_count integer;
  v_start timestamptz;
begin
  insert into public.rate_limits as rl (key, count, window_start)
  values (p_key, 1, v_now)
  on conflict (key) do update
    set count = case
          when rl.window_start < v_now - make_interval(secs => p_window_seconds) then 1
          else rl.count + 1
        end,
        window_start = case
          when rl.window_start < v_now - make_interval(secs => p_window_seconds) then v_now
          else rl.window_start
        end
  returning rl.count, rl.window_start into v_count, v_start;

  return query
    select
      (v_count <= p_limit) as allowed,
      greatest(p_limit - v_count, 0) as remaining,
      greatest(
        ceil(
          extract(
            epoch from (v_start + make_interval(secs => p_window_seconds) - v_now)
          )
        )::integer,
        0
      ) as retry_after_seconds;
end;
$$;

revoke all on function public.consume_rate_limit(text, integer, integer) from public;
revoke all on function public.consume_rate_limit(text, integer, integer) from anon;
revoke all on function public.consume_rate_limit(text, integer, integer) from authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;

-- Audit log autentikasi (IP disimpan sebagai hash).
create table if not exists public.auth_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  event text not null,
  ip_hash text not null,
  user_agent text not null default '',
  detail text not null default ''
);

create index if not exists auth_logs_created_at_idx
  on public.auth_logs (created_at desc);

alter table public.auth_logs enable row level security;

-- Retensi: bersihkan baris rate limit dan audit log yang sudah kedaluwarsa.
create or replace function public.prune_rate_limits(
  p_older_than interval default '1 day'
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted bigint;
begin
  -- Jangan izinkan retensi di bawah window terpanjang: menghapus baris yang
  -- masih aktif sama saja mereset hitungan rate limit.
  if p_older_than < interval '1 hour' then
    raise exception 'Retensi rate limit minimal 1 jam.';
  end if;

  delete from public.rate_limits
  where window_start < now() - p_older_than;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

create or replace function public.prune_auth_logs(
  p_older_than interval default '90 days'
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted bigint;
begin
  -- Audit log adalah bukti insiden; jangan sampai terhapus karena salah isi.
  if p_older_than < interval '1 day' then
    raise exception 'Retensi audit log minimal 1 hari.';
  end if;

  delete from public.auth_logs
  where created_at < now() - p_older_than;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

create or replace function public.prune_security_data(
  p_rate_limit_after interval default '1 day',
  p_auth_log_after interval default '90 days'
)
returns table (rate_limits_deleted bigint, auth_logs_deleted bigint)
language sql
security definer
set search_path = public
as $$
  select
    public.prune_rate_limits(p_rate_limit_after),
    public.prune_auth_logs(p_auth_log_after);
$$;

revoke all on function public.prune_rate_limits(interval) from public;
revoke all on function public.prune_rate_limits(interval) from anon;
revoke all on function public.prune_rate_limits(interval) from authenticated;
grant execute on function public.prune_rate_limits(interval) to service_role;

revoke all on function public.prune_auth_logs(interval) from public;
revoke all on function public.prune_auth_logs(interval) from anon;
revoke all on function public.prune_auth_logs(interval) from authenticated;
grant execute on function public.prune_auth_logs(interval) to service_role;

revoke all on function public.prune_security_data(interval, interval) from public;
revoke all on function public.prune_security_data(interval, interval) from anon;
revoke all on function public.prune_security_data(interval, interval) from authenticated;
grant execute on function public.prune_security_data(interval, interval) to service_role;

-- Replay protection TOTP: langkah terakhir yang sudah dipakai.
create table if not exists public.totp_state (
  id text primary key default 'admin',
  last_step bigint not null default -1,
  updated_at timestamptz not null default now()
);

alter table public.totp_state enable row level security;

create or replace function public.consume_totp_step(p_step bigint)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer;
begin
  insert into public.totp_state as ts (id, last_step, updated_at)
  values ('admin', p_step, now())
  on conflict (id) do update
    set last_step = excluded.last_step,
        updated_at = excluded.updated_at
    where ts.last_step < excluded.last_step;

  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$;

revoke all on function public.consume_totp_step(bigint) from public;
revoke all on function public.consume_totp_step(bigint) from anon;
revoke all on function public.consume_totp_step(bigint) from authenticated;
grant execute on function public.consume_totp_step(bigint) to service_role;

-- Jadwalkan pembersihan harian kalau pg_cron sudah aktif.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'prune-security-data',
      '17 3 * * *',
      $cron$select public.prune_security_data();$cron$
    );
  else
    raise notice 'pg_cron belum aktif; jalankan prune_security_data() secara manual atau aktifkan pg_cron.';
  end if;
exception
  when others then
    raise notice 'Gagal menjadwalkan prune_security_data: %', sqlerrm;
end;
$$;

-- Lampiran pesanan disimpan di bucket privat. Akses hanya lewat service role
-- di server; route admin memeriksa sesi sebelum mengirim file ke admin.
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
