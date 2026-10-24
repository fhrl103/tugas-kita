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

export function verifyTotpCode(code: string): boolean {
  if (getTotpStatus() !== "enabled") return false;

  const token = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(token)) return false;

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
    return totp.validate({ token, window: 1 }) !== null;
  } catch {
    return false;
  }
}
