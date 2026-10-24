-- Mencegah replay kode TOTP: menyimpan langkah terakhir yang sudah dipakai.
-- Hanya diakses lewat service role dari server.

create table if not exists public.totp_state (
  id text primary key default 'admin',
  last_step bigint not null default -1,
  updated_at timestamptz not null default now()
);

alter table public.totp_state enable row level security;

-- Atomik: hanya menaikkan last_step jika step baru lebih besar.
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
