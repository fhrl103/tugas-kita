import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { cookieStore } = vi.hoisted(() => ({
  cookieStore: new Map<string, string>(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      cookieStore.has(name)
        ? { name, value: cookieStore.get(name) as string }
        : undefined,
    set: (name: string, value: string) => {
      cookieStore.set(name, value);
    },
    delete: (name: string) => {
      cookieStore.delete(name);
    },
  }),
}));

import {
  checkPassword,
  createToken,
  endAdminSession,
  isAdmin,
  isAdminConfigured,
  startAdminSession,
} from "@/lib/auth";

const PASSWORD = "test-password-123";
const SECRET = "test-session-secret-0123456789abcdef";

beforeEach(() => {
  vi.stubEnv("ADMIN_PASSWORD", PASSWORD);
  vi.stubEnv("SESSION_SECRET", SECRET);
  cookieStore.clear();
});

afterEach(() => {
  cookieStore.clear();
});

describe("konfigurasi admin", () => {
  it("menganggap admin terkonfigurasi dengan password dan secret valid", () => {
    expect(isAdminConfigured()).toBe(true);
  });

  it("fail-closed jika ADMIN_PASSWORD kosong", () => {
    vi.stubEnv("ADMIN_PASSWORD", "");
    expect(isAdminConfigured()).toBe(false);
    expect(checkPassword("apa saja")).toBe(false);
  });

  it("fail-closed jika ADMIN_PASSWORD kurang dari 16 karakter", () => {
    vi.stubEnv("ADMIN_PASSWORD", "pendek-sekali-1");
    expect(isAdminConfigured()).toBe(false);
    expect(checkPassword("pendek-sekali-1")).toBe(false);
  });

  it("menerima ADMIN_PASSWORD tepat 16 karakter", () => {
    vi.stubEnv("ADMIN_PASSWORD", "0123456789abcdef");
    expect(isAdminConfigured()).toBe(true);
    expect(checkPassword("0123456789abcdef")).toBe(true);
  });

  it("fail-closed jika ADMIN_PASSWORD hanya berisi spasi", () => {
    vi.stubEnv("ADMIN_PASSWORD", "                ");
    expect(isAdminConfigured()).toBe(false);
    expect(checkPassword("                ")).toBe(false);
  });

  it("fail-closed jika SESSION_SECRET terlalu pendek", () => {
    vi.stubEnv("SESSION_SECRET", "pendek");
    expect(isAdminConfigured()).toBe(false);
    expect(() => createToken()).toThrow();
  });
});

describe("checkPassword", () => {
  it("menerima password yang tepat", () => {
    expect(checkPassword(PASSWORD)).toBe(true);
  });

  it("menolak password yang salah", () => {
    expect(checkPassword("password-lain")).toBe(false);
    expect(checkPassword("")).toBe(false);
  });
});

describe("sesi admin", () => {
  it("membuat sesi yang valid lalu menghapusnya saat logout", async () => {
    expect(await isAdmin()).toBe(false);

    await startAdminSession();
    expect(cookieStore.get("tk_admin")).toBeTruthy();
    expect(await isAdmin()).toBe(true);

    await endAdminSession();
    expect(await isAdmin()).toBe(false);
  });

  it("menolak cookie yang dimodifikasi", async () => {
    await startAdminSession();
    const token = cookieStore.get("tk_admin") as string;
    const parts = token.split(".");
    parts[2] = "0".repeat(parts[2].length);
    cookieStore.set("tk_admin", parts.join("."));

    expect(await isAdmin()).toBe(false);
  });

  it("menolak sesi setelah password diganti", async () => {
    await startAdminSession();
    expect(await isAdmin()).toBe(true);

    vi.stubEnv("ADMIN_PASSWORD", "password-baru-456");
    expect(await isAdmin()).toBe(false);
  });

  it("menolak sesi setelah 8 jam", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));

    await startAdminSession();
    expect(await isAdmin()).toBe(true);

    vi.advanceTimersByTime(8 * 60 * 60 * 1000 + 1_000);
    expect(await isAdmin()).toBe(false);
  });
});
