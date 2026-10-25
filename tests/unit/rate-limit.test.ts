import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { supabaseMock } = vi.hoisted(() => ({
  supabaseMock: {
    enabled: false,
    rpcError: null as string | null,
    rpcData: null as unknown,
  },
}));

vi.mock("@/lib/supabase", () => ({
  getSupabaseClient: () =>
    supabaseMock.enabled
      ? {
          rpc: async () => ({
            data: supabaseMock.rpcData,
            error: supabaseMock.rpcError
              ? { message: supabaseMock.rpcError }
              : null,
          }),
          from: () => ({
            delete: () => ({
              eq: async () => ({ error: null }),
            }),
          }),
        }
      : null,
}));

let rateLimit: typeof import("@/lib/rate-limit");

beforeEach(async () => {
  vi.resetModules();
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  supabaseMock.enabled = false;
  supabaseMock.rpcError = null;
  supabaseMock.rpcData = null;
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
  rateLimit = await import("@/lib/rate-limit");
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("checkRateLimit fallback lokal", () => {
  it("mengizinkan sampai batas lalu memblokir", async () => {
    const key = `test:${crypto.randomUUID()}`;

    const first = await rateLimit.checkRateLimit(key, 2, 60);
    const second = await rateLimit.checkRateLimit(key, 2, 60);
    const third = await rateLimit.checkRateLimit(key, 2, 60);

    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(1);
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(0);
    expect(third.allowed).toBe(false);
    expect(third.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("reset menghapus hitungan", async () => {
    const key = `test:${crypto.randomUUID()}`;

    await rateLimit.checkRateLimit(key, 1, 60);
    expect((await rateLimit.checkRateLimit(key, 1, 60)).allowed).toBe(false);

    await rateLimit.resetRateLimit(key);
    expect((await rateLimit.checkRateLimit(key, 1, 60)).allowed).toBe(true);
  });

  it("membuka blokir setelah window habis", async () => {
    const key = `test:${crypto.randomUUID()}`;

    await rateLimit.checkRateLimit(key, 1, 60);
    expect((await rateLimit.checkRateLimit(key, 1, 60)).allowed).toBe(false);

    vi.advanceTimersByTime(61_000);

    const afterWindow = await rateLimit.checkRateLimit(key, 1, 60);
    expect(afterWindow.allowed).toBe(true);
    expect(afterWindow.remaining).toBe(0);
  });

  it("memisahkan bucket antar key", async () => {
    const keyA = `test:${crypto.randomUUID()}`;
    const keyB = `test:${crypto.randomUUID()}`;

    await rateLimit.checkRateLimit(keyA, 1, 60);
    expect((await rateLimit.checkRateLimit(keyA, 1, 60)).allowed).toBe(false);
    expect((await rateLimit.checkRateLimit(keyB, 1, 60)).allowed).toBe(true);
  });

  it("membuang bucket lokal yang sudah kedaluwarsa", async () => {
    for (let index = 0; index < 5; index += 1) {
      await rateLimit.checkRateLimit(
        `test:${index}:${crypto.randomUUID()}`,
        1,
        60,
      );
    }

    expect(rateLimit.sweepExpiredLocalBuckets()).toBe(0);

    vi.advanceTimersByTime(61_000);

    expect(rateLimit.sweepExpiredLocalBuckets()).toBeGreaterThanOrEqual(5);
    expect(rateLimit.sweepExpiredLocalBuckets()).toBe(0);
  });
});

describe("checkRateLimit dengan Supabase", () => {
  it("memakai hasil RPC saat berhasil", async () => {
    supabaseMock.enabled = true;
    supabaseMock.rpcData = [
      { allowed: false, remaining: 0, retry_after_seconds: 42 },
    ];

    const result = await rateLimit.checkRateLimit("login:test", 5, 900);
    expect(result).toEqual({
      allowed: false,
      remaining: 0,
      retryAfterSeconds: 42,
    });
  });

  it("tidak fail-open: RPC gagal jatuh ke bucket lokal", async () => {
    supabaseMock.enabled = true;
    supabaseMock.rpcError = "connection refused";
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const key = `test:${crypto.randomUUID()}`;

    const first = await rateLimit.checkRateLimit(key, 2, 60);
    const second = await rateLimit.checkRateLimit(key, 2, 60);
    const third = await rateLimit.checkRateLimit(key, 2, 60);

    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
    expect(third.allowed).toBe(false);
    expect(errorSpy).toHaveBeenCalled();
  });

  it("reset tetap membersihkan bucket lokal saat Supabase aktif", async () => {
    supabaseMock.enabled = true;
    supabaseMock.rpcError = "connection refused";
    vi.spyOn(console, "error").mockImplementation(() => {});
    const key = `test:${crypto.randomUUID()}`;

    await rateLimit.checkRateLimit(key, 1, 60);
    expect((await rateLimit.checkRateLimit(key, 1, 60)).allowed).toBe(false);

    await rateLimit.resetRateLimit(key);
    expect((await rateLimit.checkRateLimit(key, 1, 60)).allowed).toBe(true);
  });
});
