import type { PackageId } from "./types";

/**
 * Label promo + harga coret. Hanya tampilan: harga yang berlaku dan ditagih
 * selalu `price`. Set `enabled: false` (atau hapus properti `promo`) untuk
 * mematikannya di semua tempat.
 */
export interface PackagePromo {
  enabled: boolean;
  label: string;
  compareAtPrice: number;
}

/**
 * Kebijakan biaya kilat per paket:
 * - "surcharge": tenggat 1 hari atau kurang menambah biaya 50% harga paket.
 * - "unavailable": paket tidak menerima tenggat kilat; pesanan ditolak dengan
 *   pesan yang menyarankan tenggat lebih lama atau paket lain.
 * - "none": tenggat kilat diterima tanpa biaya tambahan.
 */
export type RushPolicy = "surcharge" | "unavailable" | "none";

export interface ServicePackage {
  id: PackageId;
  name: string;
  tagline: string;
  price: number;
  revisions: number;
  highlight?: boolean;
  badge?: string;
  forWhom: string;
  features: string[];
  promo?: PackagePromo;
  /** Paket ini mengenakan biaya tambahan berdasarkan jumlah halaman/slide. */
  pagePricing: boolean;
  /** Satuan yang ditampilkan ke client: "halaman" atau "slide". */
  pageUnit: string;
  rushPolicy: RushPolicy;
}

export const PACKAGES: ServicePackage[] = [
  {
    id: "hemat",
    name: "Makalah Hemat",
    tagline: "Pilihan masuk untuk tugas yang simpel.",
    price: 20000,
    revisions: 1,
    forWhom: "Tugas rutin, topik sederhana, tenggat masih longgar.",
    features: [
      "Makalah 10–15 halaman",
      "Pendampingan terarah dengan kerangka baku",
      "Topik sederhana",
      "Format rapi (DOCX/PDF)",
      "Referensi & sitasi",
      "1× revisi",
    ],
    promo: {
      enabled: true,
      label: "Harga perkenalan",
      compareAtPrice: 30000,
    },
    pagePricing: true,
    pageUnit: "halaman",
    rushPolicy: "surcharge",
  },
  {
    id: "standar",
    name: "Makalah Standar",
    tagline: "Makalah rapi plus PPT presentasi.",
    price: 30000,
    revisions: 1,
    highlight: true,
    badge: "Paling dipilih",
    forWhom: "Butuh makalah sekaligus slide untuk presentasi kelas.",
    features: [
      "Makalah 10–15 halaman",
      "Bundle PPT 10–15 slide",
      "Pemeriksaan sumber",
      "Format rapi (DOCX/PDF + PPTX)",
      "Referensi & sitasi",
      "1× revisi",
    ],
    pagePricing: true,
    pageUnit: "halaman",
    rushPolicy: "surcharge",
  },
  {
    id: "plus",
    name: "Makalah Plus",
    tagline: "Penyuntingan menyeluruh dan sumber lengkap.",
    price: 60000,
    revisions: 4,
    forWhom: "Tugas penting, butuh penyuntingan detail dan file sumber.",
    features: [
      "Makalah 10–15 halaman",
      "Penyuntingan menyeluruh",
      "Bundle file sumber rujukan",
      "Format rapi (DOCX/PDF)",
      "Referensi & sitasi",
      "4× revisi",
    ],
    pagePricing: true,
    pageUnit: "halaman",
    // Penyuntingan menyeluruh butuh waktu; tenggat kilat tidak ditawarkan.
    rushPolicy: "unavailable",
  },
  {
    id: "ppt",
    name: "PPT dari Makalah",
    tagline: "Slide presentasi dari makalah yang sudah ada.",
    price: 15000,
    revisions: 1,
    forWhom: "Sudah punya makalah, tinggal butuh slide presentasi.",
    features: [
      "10–15 slide",
      "Desain menarik & simpel",
      "Ringkasan materi",
      "File editable (opsional)",
      "1× revisi",
    ],
    // Slide dihitung flat: tidak kena biaya halaman.
    pagePricing: false,
    pageUnit: "slide",
    rushPolicy: "none",
  },
];

export const MAKALAH_PACKAGES = PACKAGES.filter((p) => p.id !== "ppt");

/**
 * Add-on revisi tambahan. Dihitung manual oleh operator (tidak mengubah
 * `price` pesanan), jadi angkanya cuma dipakai untuk teks antarmuka dan
 * catatan riwayat.
 */
export const REVISION_ADDON_PRICE = 10_000;

export function getPackage(id: string): ServicePackage | undefined {
  return PACKAGES.find((p) => p.id === id);
}

/** Harga terendah di katalog; dipakai teks marketing "mulai dari". */
export function lowestPackagePrice(packages: ServicePackage[] = PACKAGES): number {
  return Math.min(...packages.map((pkg) => pkg.price));
}

/**
 * Promo hanya berlaku kalau harga coret benar-benar lebih tinggi dari harga
 * yang ditagih, supaya kartu paket tidak pernah menampilkan diskon aneh.
 */
export function activePromo(pkg: ServicePackage): PackagePromo | null {
  if (!pkg.promo?.enabled) return null;
  if (pkg.promo.compareAtPrice <= pkg.price) return null;
  return pkg.promo;
}

export function formatRupiah(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}
