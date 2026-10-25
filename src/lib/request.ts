import { headers } from "next/headers";
import { createHash } from "crypto";
import { isIP } from "net";

export interface RequestMeta {
  ipHash: string;
  userAgent: string;
}

const DEFAULT_TRUSTED_PROXY_HOPS = 1;
const UNTRUSTED_IP = "unknown";

let warnedUntrustedIp = false;

/**
 * Jumlah proxy tepercaya langsung di depan aplikasi. Nilai tidak valid
 * dianggap 0 (jangan percaya `x-forwarded-for` sama sekali).
 */
function trustedProxyHops(): number {
  const raw = process.env.TRUSTED_PROXY_HOPS;
  if (raw === undefined || raw.trim() === "") return DEFAULT_TRUSTED_PROXY_HOPS;

  const hops = Number(raw);
  if (!Number.isInteger(hops) || hops < 0) return 0;
  return hops;
}

function isValidIp(value: string | null | undefined): value is string {
  return typeof value === "string" && value.length > 0 && isIP(value) !== 0;
}

/**
 * IP klien hanya diambil dari sumber yang tidak bisa dikirim klien:
 *
 * 1. `x-vercel-forwarded-for` — diisi platform Vercel; hanya dipakai saat
 *    benar-benar berjalan di Vercel (env `VERCEL` terisi).
 * 2. `x-forwarded-for` — setiap proxy menambahkan entri di kanan, jadi IP
 *    klien adalah entri ke-`TRUSTED_PROXY_HOPS` dari kanan. Entri di kiri
 *    bisa dipalsukan klien dan tidak pernah dipakai.
 *
 * `x-real-ip` diabaikan karena tidak bisa dipastikan diisi proxy kita.
 * Tanpa IP tepercaya semua request memakai bucket yang sama (fail-closed)
 * supaya rate limit tidak bisa dilewati dengan memalsukan header.
 */
function resolveClientIp(headerList: Headers): string {
  if (process.env.VERCEL) {
    const vercelForwarded = headerList.get("x-vercel-forwarded-for");
    const fromVercel = vercelForwarded?.split(",")[0]?.trim();
    if (isValidIp(fromVercel)) return fromVercel;
  }

  const hops = trustedProxyHops();
  const forwarded = headerList.get("x-forwarded-for");
  if (hops > 0 && forwarded) {
    const chain = forwarded.split(",").map((part) => part.trim());
    if (chain.length >= hops) {
      const candidate = chain[chain.length - hops];
      if (isValidIp(candidate)) return candidate;
    }
  }

  return UNTRUSTED_IP;
}

function warnUntrustedIpOnce(): void {
  if (warnedUntrustedIp) return;
  warnedUntrustedIp = true;
  console.warn(
    "[request] Tidak ada IP klien tepercaya; memakai bucket rate limit bersama. Periksa TRUSTED_PROXY_HOPS.",
  );
}

/**
 * Mengambil IP dari header platform/proxy dan menyimpannya sebagai hash.
 * IP mentah tidak pernah disimpan di database/log.
 */
export async function getRequestMeta(): Promise<RequestMeta> {
  const headerList = await headers();
  const ip = resolveClientIp(headerList);
  if (ip === UNTRUSTED_IP) warnUntrustedIpOnce();

  const secret = process.env.SESSION_SECRET || "dev-secret";
  const ipHash = createHash("sha256")
    .update(`${ip}:${secret}`)
    .digest("hex")
    .slice(0, 16);

  return {
    ipHash,
    userAgent: (headerList.get("user-agent") || "").slice(0, 300),
  };
}
