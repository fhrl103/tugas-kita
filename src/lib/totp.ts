import { Secret, TOTP } from "otpauth";

const ISSUER = "TugasKita";
const LABEL = "admin";
const MIN_SECRET_LENGTH = 16;

export type TotpStatus = "disabled" | "enabled" | "invalid";

function normalizeSecret(value: string): string {
  return value.replace(/[\s-]/g, "").toUpperCase();
}

/**
 * `disabled` = env kosong (2FA tidak dipakai).
 * `enabled`  = secret valid dan wajib diverifikasi saat login.
 * `invalid`  = env diisi tapi tidak valid; login harus ditolak (fail-closed).
 */
export function getTotpStatus(): TotpStatus {
  const raw = process.env.ADMIN_TOTP_SECRET;
  if (!raw || raw.trim() === "") return "disabled";

  const secret = normalizeSecret(raw);
  if (secret.length < MIN_SECRET_LENGTH) return "invalid";

  try {
    Secret.fromBase32(secret);
    return "enabled";
  } catch {
    return "invalid";
  }
}

/**
 * 2FA wajib di production: password saja tidak cukup untuk dashboard admin.
 * `ADMIN_REQUIRE_2FA=false` hanya untuk server pengujian otomatis (E2E) yang
 * sengaja berjalan tanpa secret; jangan diset di deployment nyata.
 */
export function isTotpRequired(): boolean {
  if (process.env.ADMIN_REQUIRE_2FA === "false") return false;
  return process.env.NODE_ENV === "production";
}

/**
 * Mengembalikan nomor langkah absolut (timestamp / 30 detik) dari kode yang
 * valid, atau null jika kode salah. Dipakai untuk mencegah replay.
 */
export function matchTotpStep(code: string, now = Date.now()): number | null {
  if (getTotpStatus() !== "enabled") return null;

  const token = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(token)) return null;

  try {
    const totp = new TOTP({
      issuer: ISSUER,
      label: LABEL,
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: Secret.fromBase32(
        normalizeSecret(process.env.ADMIN_TOTP_SECRET ?? ""),
      ),
    });

    // Toleransi ±1 langkah (30 detik) untuk selisih jam perangkat.
    const delta = totp.validate({ token, timestamp: now, window: 1 });
    if (delta === null) return null;

    return Math.floor(now / 30_000) + delta;
  } catch {
    return null;
  }
}

export function verifyTotpCode(code: string, now?: number): boolean {
  return matchTotpStep(code, now) !== null;
}
