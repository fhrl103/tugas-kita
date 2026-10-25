import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "crypto";

const COOKIE_NAME = "tk_admin";
const MAX_AGE_SECONDS = 60 * 60 * 8; // 8 jam
const MIN_SECRET_LENGTH = 16;
const MIN_PASSWORD_LENGTH = 16;

function getSecret(): string | null {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) return null;
  return secret;
}

/**
 * Password pendek mudah ditebak dan tidak bisa di-rate limit sampai aman,
 * jadi di bawah 16 karakter dianggap belum dikonfigurasi (fail-closed).
 */
function getAdminPassword(): string | null {
  const password = process.env.ADMIN_PASSWORD;
  if (!password || password.trim().length === 0) return null;
  if (password.length < MIN_PASSWORD_LENGTH) return null;
  return password;
}

/**
 * Fail-closed: tanpa ADMIN_PASSWORD dan SESSION_SECRET yang valid,
 * login tidak bisa dilakukan sama sekali (tidak ada password default).
 */
export function isAdminConfigured(): boolean {
  return getSecret() !== null && getAdminPassword() !== null;
}

export function checkPassword(input: string): boolean {
  const password = getAdminPassword();
  if (!password) return false;

  const given = Buffer.from(input, "utf8");
  const expected = Buffer.from(password, "utf8");
  if (given.length !== expected.length) return false;

  return timingSafeEqual(given, expected);
}

function sign(payload: string): string {
  const secret = getSecret();
  if (!secret) throw new Error("SESSION_SECRET belum dikonfigurasi.");
  return createHmac("sha256", secret).update(payload).digest("hex");
}

/**
 * Versi password diturunkan dari HMAC(secret, password).
 * Mengganti ADMIN_PASSWORD otomatis membatalkan semua sesi lama.
 */
function passwordVersion(): string | null {
  const secret = getSecret();
  const password = getAdminPassword();
  if (!secret || !password) return null;

  return createHmac("sha256", secret)
    .update(`pw:${password}`)
    .digest("hex")
    .slice(0, 24);
}

export function createToken(): string {
  const version = passwordVersion();
  if (!version) throw new Error("Admin belum dikonfigurasi.");

  const expires = Date.now() + MAX_AGE_SECONDS * 1000;
  const payload = `${expires}.${version}`;
  return `${payload}.${sign(payload)}`;
}

function verifyToken(token: string): boolean {
  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const [expires, version, signature] = parts;
  if (!expires || !version || !signature) return false;

  const expiresAt = Number(expires);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;

  const currentVersion = passwordVersion();
  if (!currentVersion) return false;

  const expectedSignature = sign(`${expires}.${version}`);
  if (!safeEqual(signature, expectedSignature)) return false;

  return safeEqual(version, currentVersion);
}

function safeEqual(a: string, b: string): boolean {
  const given = Buffer.from(a, "utf8");
  const expected = Buffer.from(b, "utf8");
  if (given.length !== expected.length) return false;
  return timingSafeEqual(given, expected);
}

export async function isAdmin(): Promise<boolean> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return false;

  try {
    return verifyToken(token);
  } catch {
    return false;
  }
}

export async function startAdminSession(): Promise<void> {
  const store = await cookies();
  store.set(COOKIE_NAME, createToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function endAdminSession(): Promise<void> {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}
