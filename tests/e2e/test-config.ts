import { tmpdir } from "node:os";
import { join } from "node:path";

export const E2E_PASSWORD = "e2e-admin-password";
export const E2E_SESSION_SECRET = "e2e-session-secret-0123456789abcdef";
export const E2E_TOTP_SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";

// Stub Telegram: server kecil yang mencatat setiap notifikasi yang dikirim
// aplikasi. Port dan file dipakai bersama oleh playwright.config.ts dan spec.
export const TELEGRAM_STUB_PORT = 3199;
export const TELEGRAM_STUB_URL = `http://127.0.0.1:${TELEGRAM_STUB_PORT}`;
export const TELEGRAM_STUB_FILE = join(
  tmpdir(),
  "tugaskita-e2e-telegram.jsonl",
);
export const E2E_TELEGRAM_TOKEN = "123456:e2e-telegram-token";
export const E2E_TELEGRAM_CHAT_ID = "-1001234567890";
export const E2E_APP_URL = "http://localhost:3100";

export const JAKARTA_TZ = "Asia/Jakarta";

/** Tanggal kalender (YYYY-MM-DD) hari ini menurut zona waktu Jakarta. */
export function jakartaToday(timeZone: string = JAKARTA_TZ): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Tenggat N hari dari hari ini menurut kalender Jakarta. `days = 1` menghasilkan
 * "besok" dan selalu masuk jendela biaya kilat.
 */
export function rushDeadline(
  days: number,
  timeZone: string = JAKARTA_TZ,
): string {
  const today = jakartaToday(timeZone);
  const [year, month, day] = today.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

export function futureDate(days = 14): string {
  return rushDeadline(days);
}

export function uniqueTitle(prefix = "E2E"): string {
  return `${prefix} ${Date.now()} ${Math.random().toString(36).slice(2, 8)}`;
}
