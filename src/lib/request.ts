import { headers } from "next/headers";
import { createHash } from "crypto";

export interface RequestMeta {
  ipHash: string;
  userAgent: string;
}

/**
 * Mengambil IP dari header platform (Vercel) dan menyimpannya sebagai hash.
 * IP mentah tidak pernah disimpan di database/log.
 */
export async function getRequestMeta(): Promise<RequestMeta> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  const vercelForwarded = headerList.get("x-vercel-forwarded-for");
  const ip =
    vercelForwarded?.split(",")[0]?.trim() ||
    forwarded?.split(",")[0]?.trim() ||
    headerList.get("x-real-ip") ||
    "unknown";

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
