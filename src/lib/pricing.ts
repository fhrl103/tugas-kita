// Perhitungan harga: biaya halaman + biaya kilat. Modul ini murni (tanpa Node
// API) supaya bisa dipakai server action, halaman admin, dan form client untuk
// menghitung angka yang sama.

import { daysBetweenIso } from "./dates";
import { formatRupiah, getPackage, type ServicePackage } from "./packages";
import type { OrderPricing } from "./types";

/** Batas jumlah halaman/slide yang bisa dipesan lewat form. */
export const PAGE_LIMITS = {
  min: 1,
  max: 100,
  /** Sampai jumlah ini tidak ada biaya tambahan. */
  freeUntil: 24,
} as const;

/**
 * Ambang kenaikan biaya halaman. Mulai 25 halaman, lalu naik tiap selang
 * bergantian 10 dan 5 halaman. Tiap ambang yang sudah dilewati menambah
 * PAGE_FEE_STEP.
 */
export const PAGE_SURCHARGE_THRESHOLDS = [
  25, 35, 40, 50, 55, 65, 70, 80, 85, 95, 100,
] as const;

export const PAGE_FEE_STEP = 5_000;

/** Tenggat dianggap kilat kalau jatuh paling lambat N hari dari hari pemesanan. */
export const RUSH_WINDOW_DAYS = 1;

/** Biaya kilat = RUSH_FEE_RATE × harga paket. */
export const RUSH_FEE_RATE = 0.5;

export type PricingResult =
  | { ok: true; pricing: OrderPricing }
  | { ok: false; error: string };

export type PagesParseResult =
  | { ok: true; value: number | null }
  | { ok: false; error: string };

export function tooManyPagesMessage(pkg: ServicePackage): string {
  return `Jumlah ${pkg.pageUnit} maksimal ${PAGE_LIMITS.max}. Untuk pesanan di atas ${PAGE_LIMITS.max} ${pkg.pageUnit}, hubungi kami lewat WhatsApp supaya bisa dihitung manual.`;
}

/** Pesan untuk paket yang tidak menyediakan layanan kilat. */
export function rushUnavailableMessage(pkg: ServicePackage): string {
  return `Paket ${pkg.name} tidak menyediakan opsi kilat (tenggat ${RUSH_WINDOW_DAYS} hari atau kurang). Pilih tenggat minimal ${RUSH_WINDOW_DAYS + 1} hari ke depan, atau ambil paket Hemat/Standar yang menyediakan opsi kilat.`;
}

/**
 * Mengubah input teks jumlah halaman menjadi angka bulat. Kosong berarti
 * "belum diisi" (null) — keharusan mengisinya diatur per paket di
 * computePricing.
 */
export function parsePages(value: string, pkg: ServicePackage): PagesParseResult {
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: null };

  if (!/^\d+$/.test(trimmed)) {
    return {
      ok: false,
      error: `Jumlah ${pkg.pageUnit} harus berupa angka bulat, contoh: 15.`,
    };
  }

  const pages = Number(trimmed);
  if (!Number.isSafeInteger(pages) || pages < PAGE_LIMITS.min) {
    return { ok: false, error: `Jumlah ${pkg.pageUnit} harus lebih dari 0.` };
  }
  if (pages > PAGE_LIMITS.max) {
    return { ok: false, error: tooManyPagesMessage(pkg) };
  }

  return { ok: true, value: pages };
}

/** Biaya halaman. Nol untuk paket yang tidak memakai biaya halaman (PPT). */
export function pageSurcharge(
  pkg: ServicePackage,
  pages: number | null,
): number {
  if (!pkg.pagePricing || pages === null) return 0;
  if (pages <= PAGE_LIMITS.freeUntil) return 0;

  const passed = PAGE_SURCHARGE_THRESHOLDS.filter(
    (threshold) => pages >= threshold,
  ).length;
  return passed * PAGE_FEE_STEP;
}

/** Biaya kilat dalam rupiah untuk paket ini (0 kalau tidak berlaku). */
export function rushSurchargeAmount(pkg: ServicePackage): number {
  if (pkg.rushPolicy !== "surcharge") return 0;
  return Math.round(pkg.price * RUSH_FEE_RATE);
}

/** True kalau tenggat jatuh paling lambat RUSH_WINDOW_DAYS hari dari hari ini. */
export function isRushDeadline(deadline: string, today: string): boolean {
  const diff = daysBetweenIso(today, deadline);
  if (Number.isNaN(diff)) return false;
  return diff <= RUSH_WINDOW_DAYS;
}

export interface PricingRequest {
  package_id: string;
  pages: number | null;
  deadline: string;
}

/**
 * Satu-satunya sumber perhitungan harga. `today` harus tanggal kalender
 * Jakarta (YYYY-MM-DD) supaya form dan server memakai hasil yang sama.
 */
export function computePricing(
  request: PricingRequest,
  today: string,
): PricingResult {
  const pkg = getPackage(request.package_id);
  if (!pkg) return { ok: false, error: "Paket yang dipilih tidak valid." };

  if (pkg.pagePricing && request.pages === null) {
    return {
      ok: false,
      error: `Jumlah ${pkg.pageUnit} wajib diisi supaya total harga bisa dihitung.`,
    };
  }

  if (request.pages !== null && request.pages > PAGE_LIMITS.max) {
    return { ok: false, error: tooManyPagesMessage(pkg) };
  }

  const rush = request.deadline
    ? isRushDeadline(request.deadline, today)
    : false;

  if (rush && pkg.rushPolicy === "unavailable") {
    return { ok: false, error: rushUnavailableMessage(pkg) };
  }

  const base_price = pkg.price;
  const page_surcharge = pageSurcharge(pkg, request.pages);
  const rush_surcharge = rush ? rushSurchargeAmount(pkg) : 0;

  return {
    ok: true,
    pricing: {
      base_price,
      page_surcharge,
      rush_surcharge,
      pages: request.pages,
      rush,
      total: base_price + page_surcharge + rush_surcharge,
    },
  };
}

export interface PricingRow {
  key: "base" | "pages" | "rush";
  label: string;
  amount: number;
}

/**
 * Baris rincian harga untuk UI. Baris bernilai nol sengaja tidak ditampilkan
 * supaya client dan admin hanya melihat komponen yang benar-benar ditagih.
 */
export function pricingRows(pricing: OrderPricing): PricingRow[] {
  const rows: PricingRow[] = [
    { key: "base", label: "Harga paket", amount: pricing.base_price },
  ];

  if (pricing.page_surcharge > 0) {
    rows.push({
      key: "pages",
      label: `Biaya halaman${pricing.pages !== null ? ` (${pricing.pages} halaman)` : ""}`,
      amount: pricing.page_surcharge,
    });
  }

  if (pricing.rush_surcharge > 0) {
    rows.push({
      key: "rush",
      label: "Biaya kilat (tenggat ≤ 1 hari)",
      amount: pricing.rush_surcharge,
    });
  }

  return rows;
}

/**
 * Catatan singkat aturan harga paket untuk halaman promosi dan form.
 * Semuanya diturunkan dari konfigurasi paket, jadi tidak ada teks yang
 * tertinggal saat harga atau kebijakan berubah.
 */
export function packagePricingNotes(pkg: ServicePackage): string[] {
  const notes: string[] = [];

  if (pkg.pagePricing) {
    notes.push(
      `Gratis sampai ${PAGE_LIMITS.freeUntil} ${pkg.pageUnit}, lalu biaya tambahan bertahap +${formatRupiah(PAGE_FEE_STEP)}.`,
    );
  } else {
    notes.push(`Harga flat, tidak tergantung jumlah ${pkg.pageUnit}.`);
  }

  if (pkg.rushPolicy === "surcharge") {
    notes.push(
      `Opsi kilat (tenggat ${RUSH_WINDOW_DAYS} hari atau kurang): +${formatRupiah(rushSurchargeAmount(pkg))}.`,
    );
  } else if (pkg.rushPolicy === "unavailable") {
    notes.push(
      `Tidak tersedia untuk tenggat kilat (minimal ${RUSH_WINDOW_DAYS + 1} hari).`,
    );
  }

  return notes;
}
