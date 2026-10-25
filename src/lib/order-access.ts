import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "crypto";

// Cookie akses per pesanan: nama cookie memuat id pesanan sehingga bukti
// kepemilikan satu pesanan tidak bisa dipakai untuk pesanan lain.
const COOKIE_PREFIX = "tk_order_access_";
const MAX_AGE_SECONDS = 60 * 60 * 8; // 8 jam
const MIN_SECRET_LENGTH = 16;
const ORDER_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getSecret(): string | null {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) return null;
  return secret;
}

/** Id pesanan ikut menjadi nama cookie: tolak apa pun yang bukan UUID. */
export function isOrderId(orderId: string): boolean {
  return ORDER_ID_PATTERN.test(orderId);
}

export function orderAccessCookieName(orderId: string): string {
  return `${COOKIE_PREFIX}${orderId}`;
}

function sign(orderId: string, expiresAt: number): string | null {
  const secret = getSecret();
  if (!secret) return null;

  return createHmac("sha256", secret)
    .update(`order-access:${orderId}:${expiresAt}`)
    .digest("hex");
}

/**
 * Token akses bertanda tangan: `<expires>.<hmac>`, terikat ke satu id
 * pesanan. Mengembalikan null jika SESSION_SECRET belum dikonfigurasi
 * (fail-closed: tanpa secret tidak ada halaman pesanan yang bisa dibuka).
 */
export function createOrderAccessToken(
  orderId: string,
  now = Date.now(),
): string | null {
  if (!isOrderId(orderId)) return null;

  const expiresAt = now + MAX_AGE_SECONDS * 1000;
  const signature = sign(orderId, expiresAt);
  if (!signature) return null;

  return `${expiresAt}.${signature}`;
}

export function verifyOrderAccessToken(
  orderId: string,
  token: string,
  now = Date.now(),
): boolean {
  if (!isOrderId(orderId)) return false;

  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const [expiresRaw, signature] = parts;
  if (!expiresRaw || !signature) return false;

  const expiresAt = Number(expiresRaw);
  if (!Number.isFinite(expiresAt) || expiresAt <= now) return false;

  const expected = sign(orderId, expiresAt);
  if (!expected) return false;

  return safeEqual(signature, expected);
}

function safeEqual(a: string, b: string): boolean {
  const given = Buffer.from(a, "utf8");
  const expected = Buffer.from(b, "utf8");
  if (given.length !== expected.length) return false;
  return timingSafeEqual(given, expected);
}

/**
 * Memberi akses ke halaman pesanan setelah pemilik terbukti (kode pelacakan +
 * 4 digit WhatsApp) atau tepat setelah pesanan dibuat. Cookie dibatasi ke
 * path pesanan itu saja.
 */
export async function grantOrderAccess(orderId: string): Promise<boolean> {
  const token = createOrderAccessToken(orderId);
  if (!token) return false;

  const store = await cookies();
  store.set(orderAccessCookieName(orderId), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: `/pesan/${orderId}`,
    maxAge: MAX_AGE_SECONDS,
  });
  return true;
}

export async function hasOrderAccess(orderId: string): Promise<boolean> {
  if (!isOrderId(orderId)) return false;

  const store = await cookies();
  const token = store.get(orderAccessCookieName(orderId))?.value;
  if (!token) return false;

  return verifyOrderAccessToken(orderId, token);
}
