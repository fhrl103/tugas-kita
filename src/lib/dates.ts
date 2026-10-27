// Utilitas tanggal kalender yang dipakai bersama validasi dan perhitungan
// harga. Semua aturan bisnis (tenggat, kilat) dihitung per hari kalender
// menurut zona waktu Jakarta, bukan per 24 jam.

const JAKARTA_TZ = "Asia/Jakarta";
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Tanggal kalender (YYYY-MM-DD) hari ini menurut zona waktu Jakarta. */
export function jakartaDate(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: JAKARTA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Menambah/mengurangi hari pada tanggal ISO tanpa peduli bulan/tahun. */
export function addDaysIso(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

/** True kalau string benar-benar tanggal kalender ISO yang ada (2026-02-30 false). */
export function isIsoCalendarDate(isoDate: string): boolean {
  return !Number.isNaN(toUtcMidnight(isoDate));
}

/**
 * Selisih hari kalender antara dua tanggal ISO. Hasil negatif berarti
 * `toDate` lebih awal dari `fromDate`. Tanggal tidak valid menghasilkan NaN.
 */
export function daysBetweenIso(fromDate: string, toDate: string): number {
  const from = toUtcMidnight(fromDate);
  const to = toUtcMidnight(toDate);
  if (Number.isNaN(from) || Number.isNaN(to)) return Number.NaN;
  return Math.round((to - from) / MS_PER_DAY);
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function toUtcMidnight(isoDate: string): number {
  if (!ISO_DATE_PATTERN.test(isoDate)) return Number.NaN;
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) {
    return Number.NaN;
  }
  const [year, month, day] = parts;
  const stamp = Date.UTC(year, month - 1, day);
  const check = new Date(stamp);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return Number.NaN;
  }
  return stamp;
}
