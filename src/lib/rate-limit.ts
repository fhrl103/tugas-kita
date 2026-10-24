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

// Fallback untuk development tanpa Supabase (per-proses).
const localBuckets = new Map<string, LocalBucket>();

/**
 * Menghitung pemakaian rate limit secara atomik.
 * Di production memakai fungsi Postgres `consume_rate_limit`;
 * tanpa Supabase memakai bucket in-memory.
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
      // Jangan memblokir seluruh pengguna ketika infrastruktur bermasalah.
      console.error("[rate-limit] RPC gagal:", error.message);
      return { allowed: true, remaining: limit, retryAfterSeconds: 0 };
    }

    const row = Array.isArray(data) ? data[0] : data;
    return {
      allowed: Boolean(row?.allowed),
      remaining: Number(row?.remaining ?? 0),
      retryAfterSeconds: Number(row?.retry_after_seconds ?? 0),
    };
  }

  const now = Date.now();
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

export async function resetRateLimit(key: string): Promise<void> {
  const supabase = getSupabaseClient();

  if (supabase) {
    const { error } = await supabase.from("rate_limits").delete().eq("key", key);
    if (error) {
      console.error("[rate-limit] reset gagal:", error.message);
    }
    return;
  }

  localBuckets.delete(key);
}
