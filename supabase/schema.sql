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
  tracking_code text
);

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

notify pgrst, 'reload schema';
