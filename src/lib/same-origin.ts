/**
 * Pemeriksaan asal request untuk endpoint unggahan. Endpoint ini tidak
 * memakai cookie sesi, jadi request lintas-asal ditolak untuk menutup CSRF
 * lewat `<form>` pihak ketiga.
 *
 * Request tanpa header `Origin` (mis. curl atau server-to-server) diterima
 * selama `Sec-Fetch-Site` tidak menandakan lintas-asal; browser selalu
 * mengirim `Origin` untuk POST multipart.
 */
export function isSameOriginRequest(headers: Headers): boolean {
  if (headers.get("sec-fetch-site") === "cross-site") return false;

  const origin = headers.get("origin");
  if (!origin) return true;

  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }

  const host = (headers.get("x-forwarded-host") ?? headers.get("host") ?? "")
    .split(",")[0]
    .trim();

  return host.length > 0 && originHost === host;
}
