import { beforeEach, describe, expect, it, vi } from "vitest";

const { headerStore } = vi.hoisted(() => ({
  headerStore: new Map<string, string>(),
}));

vi.mock("next/headers", () => ({
  headers: async () => ({
    get: (name: string) => headerStore.get(name.toLowerCase()) ?? null,
  }),
}));

import { getRequestMeta } from "@/lib/request";

const SECRET = "test-session-secret-0123456789abcdef";

beforeEach(() => {
  headerStore.clear();
  vi.stubEnv("SESSION_SECRET", SECRET);
});

describe("getRequestMeta", () => {
  it("memprioritaskan x-vercel-forwarded-for", async () => {
    headerStore.set("x-vercel-forwarded-for", "203.0.113.1, 10.0.0.1");
    headerStore.set("x-forwarded-for", "203.0.113.2");
    headerStore.set("x-real-ip", "203.0.113.3");

    const meta = await getRequestMeta();
    const expected = await hashFor("203.0.113.1");
    expect(meta.ipHash).toBe(expected);
  });

  it("memakai x-forwarded-for jika header Vercel tidak ada", async () => {
    headerStore.set("x-forwarded-for", "203.0.113.2, 10.0.0.1");
    headerStore.set("x-real-ip", "203.0.113.3");

    const meta = await getRequestMeta();
    expect(meta.ipHash).toBe(await hashFor("203.0.113.2"));
  });

  it("memakai x-real-ip sebagai fallback", async () => {
    headerStore.set("x-real-ip", "203.0.113.3");

    const meta = await getRequestMeta();
    expect(meta.ipHash).toBe(await hashFor("203.0.113.3"));
  });

  it("memakai unknown jika tidak ada header IP", async () => {
    const meta = await getRequestMeta();
    expect(meta.ipHash).toBe(await hashFor("unknown"));
  });

  it("hash stabil untuk IP yang sama dan berubah jika secret berubah", async () => {
    headerStore.set("x-forwarded-for", "203.0.113.9");

    const first = await getRequestMeta();
    const second = await getRequestMeta();
    expect(first.ipHash).toBe(second.ipHash);

    vi.stubEnv("SESSION_SECRET", "secret-lain-0123456789abcdef");
    const third = await getRequestMeta();
    expect(third.ipHash).not.toBe(first.ipHash);
  });

  it("memotong user-agent menjadi 300 karakter", async () => {
    headerStore.set("user-agent", "a".repeat(500));

    const meta = await getRequestMeta();
    expect(meta.userAgent).toHaveLength(300);
  });
});

async function hashFor(ip: string): Promise<string> {
  const { createHash } = await import("node:crypto");
  return createHash("sha256")
    .update(`${ip}:${SECRET}`)
    .digest("hex")
    .slice(0, 16);
}
