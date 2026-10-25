import { getSupabaseClient } from "./supabase";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface LocalBucket {
  count: number;
  resetAt: number;
}

// Fallback per-proses: dipakai saat Supabase tidak dikonfigurasi atau saat
// fungsi RPC gagal, supaya proteksi tidak hilang sama sekali.
const localBuckets = new Map<string, LocalBucket>();

// Map ini hidup selama proses; tanpa pembersihan, bucket dari IP yang sudah
// lama tidak kembali akan menumpuk terus.
const LOCAL_MAX_BUCKETS = 1_000;

/** Membuang bucket yang window-nya sudah lewat dan mengembalikan jumlahnya. */
export function sweepExpiredLocalBuckets(now = Date.now()): number {
  let removed = 0;
  for (const [key, bucket] of localBuckets) {
    if (bucket.resetAt <= now) {
      localBuckets.delete(key);
      removed += 1;
    }
  }
  return removed;
}

function checkLocalRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): RateLimitResult {
  const now = Date.now();

  if (localBuckets.size >= LOCAL_MAX_BUCKETS) {
    sweepExpiredLocalBuckets(now);
  }

  const bucket = localBuckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    localBuckets.set(key, {
      count: 1,
      resetAt: now + windowSeconds * 1000,
    });
    return { allowed: true, remaining: limit - 1, retryAfterSeconds: 0 };
  }

  bucket.count += 1;
  return {
    allowed: bucket.count <= limit,
    remaining: Math.max(limit - bucket.count, 0),
    retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000),
  };
}

/**
 * Menghitung pemakaian rate limit secara atomik.
 * Di production memakai fungsi Postgres `consume_rate_limit`.
 *
 * Kalau RPC gagal, penghitungan jatuh ke bucket in-memory (per-proses),
 * bukan fail-open: gangguan database tidak boleh mematikan proteksi
 * brute force login, pembuatan pesanan, maupun pencarian kode.
 */
export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const supabase = getSupabaseClient();

  if (supabase) {
    const { data, error } = await supabase.rpc("consume_rate_limit", {
      p_key: key,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });

    if (error) {
      console.error(
        "[rate-limit] RPC gagal, memakai bucket lokal:",
        error.message,
      );
      return checkLocalRateLimit(key, limit, windowSeconds);
    }

    const row = Array.isArray(data) ? data[0] : data;
    return {
      allowed: Boolean(row?.allowed),
      remaining: Number(row?.remaining ?? 0),
      retryAfterSeconds: Number(row?.retry_after_seconds ?? 0),
    };
  }

  return checkLocalRateLimit(key, limit, windowSeconds);
}

export async function resetRateLimit(key: string): Promise<void> {
  // Selalu bersihkan bucket lokal: bisa jadi hitungan terakhir memakai
  // fallback saat RPC gagal.
  localBuckets.delete(key);

  const supabase = getSupabaseClient();
  if (!supabase) return;

  const { error } = await supabase.from("rate_limits").delete().eq("key", key);
  if (error) {
    console.error("[rate-limit] reset gagal:", error.message);
  }
}
