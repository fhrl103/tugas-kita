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
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("TRUSTED_PROXY_HOPS", "");
});

describe("getRequestMeta", () => {
  it("memprioritaskan x-vercel-forwarded-for saat berjalan di Vercel", async () => {
    vi.stubEnv("VERCEL", "1");
    headerStore.set("x-vercel-forwarded-for", "203.0.113.1, 10.0.0.1");
    headerStore.set("x-forwarded-for", "203.0.113.2");
    headerStore.set("x-real-ip", "203.0.113.3");

    const meta = await getRequestMeta();
    expect(meta.ipHash).toBe(await hashFor("203.0.113.1"));
  });

  it("mengabaikan x-vercel-forwarded-for di luar Vercel", async () => {
    headerStore.set("x-vercel-forwarded-for", "203.0.113.1");
    headerStore.set("x-forwarded-for", "203.0.113.2");

    const meta = await getRequestMeta();
    expect(meta.ipHash).toBe(await hashFor("203.0.113.2"));
  });

  it("memakai entri XFF paling kanan, bukan entri yang bisa dipalsukan", async () => {
    headerStore.set("x-forwarded-for", "203.0.113.2, 10.0.0.1");
    headerStore.set("x-real-ip", "203.0.113.3");

    const meta = await getRequestMeta();
    expect(meta.ipHash).toBe(await hashFor("10.0.0.1"));
  });

  it("menghitung XFF dari kanan sesuai TRUSTED_PROXY_HOPS", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "2");
    headerStore.set("x-forwarded-for", "1.1.1.1, 203.0.113.2, 10.0.0.1");

    const meta = await getRequestMeta();
    expect(meta.ipHash).toBe(await hashFor("203.0.113.2"));
  });

  it("memakai bucket bersama jika rantai XFF lebih pendek dari jumlah hop", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "2");
    headerStore.set("x-forwarded-for", "203.0.113.2");

    const meta = await getRequestMeta();
    expect(meta.ipHash).toBe(await hashFor("unknown"));
  });

  it("mengabaikan x-real-ip karena tidak pasti diisi proxy kita", async () => {
    headerStore.set("x-real-ip", "203.0.113.3");

    const meta = await getRequestMeta();
    expect(meta.ipHash).toBe(await hashFor("unknown"));
  });

  it("mengabaikan TRUSTED_PROXY_HOPS yang tidak valid", async () => {
    headerStore.set("x-forwarded-for", "203.0.113.2");

    vi.stubEnv("TRUSTED_PROXY_HOPS", "abc");
    expect((await getRequestMeta()).ipHash).toBe(await hashFor("unknown"));

    vi.stubEnv("TRUSTED_PROXY_HOPS", "-1");
    expect((await getRequestMeta()).ipHash).toBe(await hashFor("unknown"));

    vi.stubEnv("TRUSTED_PROXY_HOPS", "0");
    expect((await getRequestMeta()).ipHash).toBe(await hashFor("unknown"));
  });

  it("menolak nilai XFF yang bukan alamat IP", async () => {
    headerStore.set("x-forwarded-for", "bukan-ip, 203.0.113.2<script>");

    const meta = await getRequestMeta();
    expect(meta.ipHash).toBe(await hashFor("unknown"));
  });

  it("memakai unknown jika tidak ada header IP", async () => {
    const meta = await getRequestMeta();
    expect(meta.ipHash).toBe(await hashFor("unknown"));
  });

  it("tidak menurunkan hash IP tanpa SESSION_SECRET yang valid", async () => {
    headerStore.set("x-forwarded-for", "203.0.113.2");
    vi.stubEnv("SESSION_SECRET", "");

    const first = await getRequestMeta();
    expect(first.ipHash).toBe("unconfigured");

    headerStore.set("x-forwarded-for", "198.51.100.7");
    expect((await getRequestMeta()).ipHash).toBe("unconfigured");

    vi.stubEnv("SESSION_SECRET", "pendek");
    expect((await getRequestMeta()).ipHash).toBe("unconfigured");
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
