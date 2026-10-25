import { Secret, TOTP } from "otpauth";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getTotpStatus, isTotpRequired, verifyTotpCode } from "@/lib/totp";

const SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";

function makeTotp(): TOTP {
  return new TOTP({
    issuer: "TugasKita",
    label: "admin",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(SECRET),
  });
}

beforeEach(() => {
  vi.stubEnv("ADMIN_TOTP_SECRET", SECRET);
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("getTotpStatus", () => {
  it("disabled jika env kosong", () => {
    vi.stubEnv("ADMIN_TOTP_SECRET", "");
    expect(getTotpStatus()).toBe("disabled");
  });

  it("invalid jika secret terlalu pendek", () => {
    vi.stubEnv("ADMIN_TOTP_SECRET", "ABC123");
    expect(getTotpStatus()).toBe("invalid");
  });

  it("invalid jika secret bukan base32", () => {
    vi.stubEnv("ADMIN_TOTP_SECRET", "INI-BUKAN-SECRET-BASE32-YANG-VALID!");
    expect(getTotpStatus()).toBe("invalid");
  });

  it("enabled jika secret valid", () => {
    expect(getTotpStatus()).toBe("enabled");
  });
});

describe("isTotpRequired", () => {
  it("wajib di production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(isTotpRequired()).toBe(true);
  });

  it("tidak wajib di luar production", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(isTotpRequired()).toBe(false);

    vi.stubEnv("NODE_ENV", "test");
    expect(isTotpRequired()).toBe(false);
  });

  it("bisa dimatikan eksplisit untuk server pengujian otomatis", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_REQUIRE_2FA", "false");
    expect(isTotpRequired()).toBe(false);
  });
});

describe("verifyTotpCode", () => {
  const totp = makeTotp();

  it("menerima kode yang sedang berlaku", () => {
    expect(verifyTotpCode(totp.generate())).toBe(true);
  });

  it("menerima kode dari satu langkah sebelumnya", () => {
    const code = totp.generate({
      timestamp: new Date("2025-12-31T23:59:30.000Z").getTime(),
    });
    expect(verifyTotpCode(code)).toBe(true);
  });

  it("menolak kode dari dua langkah sebelumnya", () => {
    const code = totp.generate({
      timestamp: new Date("2025-12-31T23:59:00.000Z").getTime(),
    });
    expect(verifyTotpCode(code)).toBe(false);
  });

  it("menolak kode salah, kosong, atau bukan 6 digit", () => {
    const current = totp.generate();
    const wrong = current === "000000" ? "111111" : "000000";

    expect(verifyTotpCode(wrong)).toBe(false);
    expect(verifyTotpCode("")).toBe(false);
    expect(verifyTotpCode("12345")).toBe(false);
    expect(verifyTotpCode("abcdef")).toBe(false);
  });

  it("mengabaikan spasi pada kode", () => {
    const current = totp.generate();
    expect(verifyTotpCode(`${current.slice(0, 3)} ${current.slice(3)}`)).toBe(
      true,
    );
  });

  it("menolak semua kode jika 2FA disabled", () => {
    vi.stubEnv("ADMIN_TOTP_SECRET", "");
    expect(verifyTotpCode(totp.generate())).toBe(false);
  });

  it("menolak semua kode jika secret invalid", () => {
    vi.stubEnv("ADMIN_TOTP_SECRET", "pendek");
    expect(verifyTotpCode(totp.generate())).toBe(false);
  });
});
