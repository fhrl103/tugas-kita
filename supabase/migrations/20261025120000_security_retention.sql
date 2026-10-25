-- Retensi data keamanan: baris `rate_limits` dan `auth_logs` tidak boleh
-- tumbuh selamanya.
--
-- `rate_limits` hanya berguna selama window-nya berjalan (paling lama 1 jam),
-- sedangkan `auth_logs` disimpan lebih lama untuk investigasi. Keduanya
-- dibersihkan lewat fungsi di bawah ini; jadwalkan dengan pg_cron (lihat
-- README bagian "Retensi data keamanan").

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

-- Jadwalkan harian kalau pg_cron sudah aktif di project. Kalau belum,
-- migrasi tetap jalan; aktifkan pg_cron lalu jalankan blok ini lagi.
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

notify pgrst, 'reload schema';
