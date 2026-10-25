import { beforeEach, describe, expect, it, vi } from "vitest";

const { cookieStore, cookieOptions } = vi.hoisted(() => ({
  cookieStore: new Map<string, string>(),
  cookieOptions: new Map<string, Record<string, unknown> | undefined>(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      cookieStore.has(name)
        ? { name, value: cookieStore.get(name) as string }
        : undefined,
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      cookieStore.set(name, value);
      cookieOptions.set(name, options);
    },
    delete: (name: string) => {
      cookieStore.delete(name);
      cookieOptions.delete(name);
    },
  }),
}));

import {
  createOrderAccessToken,
  grantOrderAccess,
  hasOrderAccess,
  isOrderId,
  orderAccessCookieName,
  verifyOrderAccessToken,
} from "@/lib/order-access";

const SECRET = "test-session-secret-0123456789abcdef";
const ORDER_ID = "3f1c2b4a-5d6e-4f70-8a91-b2c3d4e5f607";
const OTHER_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  cookieStore.clear();
  cookieOptions.clear();
});

describe("isOrderId", () => {
  it("menerima UUID dan menolak bentuk lain", () => {
    expect(isOrderId(ORDER_ID)).toBe(true);
    expect(isOrderId(ORDER_ID.toUpperCase())).toBe(true);
    expect(isOrderId("abc")).toBe(false);
    expect(isOrderId("")).toBe(false);
    expect(isOrderId(`${ORDER_ID}; Domain=evil.example`)).toBe(false);
  });
});

describe("token akses pesanan", () => {
  it("membuat token yang valid untuk pesanan yang sama", () => {
    const token = createOrderAccessToken(ORDER_ID);
    expect(token).toBeTruthy();
    expect(verifyOrderAccessToken(ORDER_ID, token as string)).toBe(true);
  });

  it("menolak token milik pesanan lain", () => {
    const token = createOrderAccessToken(ORDER_ID) as string;
    expect(verifyOrderAccessToken(OTHER_ID, token)).toBe(false);
  });

  it("menolak token yang dimodifikasi", () => {
    const token = createOrderAccessToken(ORDER_ID) as string;
    const [expires, signature] = token.split(".") as [string, string];

    const tamperedSignature = `${signature.slice(0, -1)}${
      signature.endsWith("0") ? "1" : "0"
    }`;
    expect(
      verifyOrderAccessToken(ORDER_ID, `${expires}.${tamperedSignature}`),
    ).toBe(false);
    expect(verifyOrderAccessToken(ORDER_ID, signature)).toBe(false);
    expect(verifyOrderAccessToken(ORDER_ID, "")).toBe(false);

    const forgedExpiry = String(Number(expires) + 60_000);
    expect(
      verifyOrderAccessToken(ORDER_ID, `${forgedExpiry}.${signature}`),
    ).toBe(false);
  });

  it("kedaluwarsa setelah 8 jam", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));

    const token = createOrderAccessToken(ORDER_ID) as string;
    expect(verifyOrderAccessToken(ORDER_ID, token)).toBe(true);

    vi.advanceTimersByTime(8 * 60 * 60 * 1000 - 1_000);
    expect(verifyOrderAccessToken(ORDER_ID, token)).toBe(true);

    vi.advanceTimersByTime(2_000);
    expect(verifyOrderAccessToken(ORDER_ID, token)).toBe(false);
  });

  it("fail-closed tanpa SESSION_SECRET yang valid", () => {
    vi.stubEnv("SESSION_SECRET", "");
    expect(createOrderAccessToken(ORDER_ID)).toBeNull();

    vi.stubEnv("SESSION_SECRET", "pendek");
    expect(createOrderAccessToken(ORDER_ID)).toBeNull();
    expect(verifyOrderAccessToken(ORDER_ID, "123.hmac")).toBe(false);
  });
});

describe("cookie akses pesanan", () => {
  it("menyimpan cookie httpOnly yang dibatasi ke path pesanan", async () => {
    expect(await hasOrderAccess(ORDER_ID)).toBe(false);
    expect(await grantOrderAccess(ORDER_ID)).toBe(true);

    const name = orderAccessCookieName(ORDER_ID);
    expect(cookieStore.has(name)).toBe(true);

    const options = cookieOptions.get(name);
    expect(options?.httpOnly).toBe(true);
    expect(options?.sameSite).toBe("lax");
    expect(options?.path).toBe(`/pesan/${ORDER_ID}`);
    expect(options?.maxAge).toBe(8 * 60 * 60);

    expect(await hasOrderAccess(ORDER_ID)).toBe(true);
    expect(await hasOrderAccess(OTHER_ID)).toBe(false);
  });

  it("menolak cookie yang dimodifikasi dan yang sudah dihapus", async () => {
    await grantOrderAccess(ORDER_ID);
    const name = orderAccessCookieName(ORDER_ID);
    cookieStore.set(name, "9999999999999.deadbeef");

    expect(await hasOrderAccess(ORDER_ID)).toBe(false);

    cookieStore.delete(name);
    expect(await hasOrderAccess(ORDER_ID)).toBe(false);
  });

  it("tidak menyimpan cookie untuk id yang bukan UUID", async () => {
    expect(await grantOrderAccess(`${ORDER_ID}\r\nSet-Cookie: x=1`)).toBe(false);
    expect(await grantOrderAccess("abc")).toBe(false);
    expect(cookieStore.size).toBe(0);
  });

  it("tidak memberi akses tanpa SESSION_SECRET", async () => {
    vi.stubEnv("SESSION_SECRET", "");
    expect(await grantOrderAccess(ORDER_ID)).toBe(false);
    expect(cookieStore.size).toBe(0);
    expect(await hasOrderAccess(ORDER_ID)).toBe(false);
  });
});
