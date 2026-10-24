import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let rateLimit: typeof import("@/lib/rate-limit");

beforeEach(async () => {
  vi.resetModules();
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
  rateLimit = await import("@/lib/rate-limit");
});

afterEach(() => {
  vi.useRealTimers();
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
});
