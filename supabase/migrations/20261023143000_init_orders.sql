-- Tabel pesanan TugasKita.
-- Dipakai oleh aplikasi (server actions) melalui service role.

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
  history jsonb not null default '[]'::jsonb
);

create index if not exists orders_status_idx on public.orders (status);
create index if not exists orders_created_at_idx on public.orders (created_at desc);

alter table public.orders enable row level security;

notify pgrst, 'reload schema';
