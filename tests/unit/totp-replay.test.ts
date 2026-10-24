import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Secret, TOTP } from "otpauth";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
const NOW = new Date("2026-01-01T00:00:00.000Z").getTime();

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

let dataDir: string;
let totp: typeof import("@/lib/totp");
let replay: typeof import("@/lib/totp-replay");

beforeEach(async () => {
  vi.resetModules();
  dataDir = await mkdtemp(join(tmpdir(), "tugaskita-totp-"));
  vi.stubEnv("LOCAL_DATA_DIR", dataDir);
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubEnv("ADMIN_TOTP_SECRET", SECRET);
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  totp = await import("@/lib/totp");
  replay = await import("@/lib/totp-replay");
});

afterEach(async () => {
  vi.useRealTimers();
  await rm(dataDir, { recursive: true, force: true });
});

describe("matchTotpStep", () => {
  it("mengembalikan nomor langkah saat ini untuk kode yang valid", () => {
    const code = makeTotp().generate({ timestamp: NOW });
    expect(totp.matchTotpStep(code, NOW)).toBe(Math.floor(NOW / 30_000));
  });

  it("mengembalikan langkah sebelumnya untuk kode yang masih ditoleransi", () => {
    const code = makeTotp().generate({ timestamp: NOW - 30_000 });
    expect(totp.matchTotpStep(code, NOW)).toBe(Math.floor(NOW / 30_000) - 1);
  });

  it("mengembalikan null untuk kode salah atau di luar toleransi", () => {
    const old = makeTotp().generate({ timestamp: NOW - 60_000 });
    expect(totp.matchTotpStep(old, NOW)).toBeNull();
    expect(totp.matchTotpStep("000000", NOW)).toBeNull();
  });

  it("verifyTotpCode tetap konsisten dengan matchTotpStep", () => {
    const code = makeTotp().generate({ timestamp: NOW });
    expect(totp.verifyTotpCode(code, NOW)).toBe(true);
    expect(totp.verifyTotpCode("000000", NOW)).toBe(false);
  });
});

describe("consumeTotpStep (fallback lokal)", () => {
  it("menerima langkah pertama kali", async () => {
    expect(await replay.consumeTotpStep(100)).toBe(true);
  });

  it("menolak langkah yang sama (replay)", async () => {
    expect(await replay.consumeTotpStep(100)).toBe(true);
    expect(await replay.consumeTotpStep(100)).toBe(false);
  });

  it("menolak langkah yang lebih lama dari yang terakhir dipakai", async () => {
    expect(await replay.consumeTotpStep(100)).toBe(true);
    expect(await replay.consumeTotpStep(99)).toBe(false);
  });

  it("menerima langkah yang lebih baru", async () => {
    expect(await replay.consumeTotpStep(100)).toBe(true);
    expect(await replay.consumeTotpStep(101)).toBe(true);
  });

  it("state bertahan setelah modul dimuat ulang (proses baru)", async () => {
    expect(await replay.consumeTotpStep(200)).toBe(true);

    vi.resetModules();
    const fresh = await import("@/lib/totp-replay");
    expect(await fresh.consumeTotpStep(200)).toBe(false);
    expect(await fresh.consumeTotpStep(201)).toBe(true);
  });

  it("panggilan paralel dengan langkah sama hanya satu yang lolos", async () => {
    const results = await Promise.all([
      replay.consumeTotpStep(300),
      replay.consumeTotpStep(300),
      replay.consumeTotpStep(300),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });
});
