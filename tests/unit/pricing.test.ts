import { describe, expect, it } from "vitest";
import { getPackage } from "@/lib/packages";
import {
  PAGE_FEE_STEP,
  PAGE_LIMITS,
  PAGE_SURCHARGE_THRESHOLDS,
  RUSH_FEE_RATE,
  RUSH_WINDOW_DAYS,
  computePricing,
  isRushDeadline,
  pageSurcharge,
  packagePricingNotes,
  parsePages,
  pricingRows,
  rushSurchargeAmount,
  rushUnavailableMessage,
  tooManyPagesMessage,
} from "@/lib/pricing";
import type { PackageId } from "@/lib/types";

// Hari pemesanan menurut kalender Jakarta.
const TODAY = "2026-10-27";
const NORMAL = "2026-11-15";
const RUSH_TODAY = "2026-10-27";
const RUSH_TOMORROW = "2026-10-28";
const NOT_RUSH = "2026-10-29";

function pkg(id: PackageId) {
  const found = getPackage(id);
  if (!found) throw new Error(`paket ${id} tidak ada`);
  return found;
}

function totalFor(
  id: PackageId,
  pages: number | null,
  deadline: string = NORMAL,
): number {
  const result = computePricing({ package_id: id, pages, deadline }, TODAY);
  if (!result.ok) throw new Error(`perhitungan gagal: ${result.error}`);
  return result.pricing.total;
}

function errorFor(
  id: PackageId,
  pages: number | null,
  deadline: string = NORMAL,
): string {
  const result = computePricing({ package_id: id, pages, deadline }, TODAY);
  if (result.ok) throw new Error("perhitungan seharusnya gagal");
  return result.error;
}

describe("biaya halaman", () => {
  it("gratis sampai 24 halaman", () => {
    expect(pageSurcharge(pkg("hemat"), 1)).toBe(0);
    expect(pageSurcharge(pkg("hemat"), 20)).toBe(0);
    expect(pageSurcharge(pkg("hemat"), 24)).toBe(0);
  });

  it("naik tiap ambang dengan selang bergantian 10 dan 5", () => {
    const expected = [
      [25, 5_000],
      [34, 5_000],
      [35, 10_000],
      [39, 10_000],
      [40, 15_000],
      [49, 15_000],
      [50, 20_000],
      [54, 20_000],
      [55, 25_000],
      [64, 25_000],
      [65, 30_000],
      [69, 30_000],
      [70, 35_000],
      [79, 35_000],
      [80, 40_000],
      [84, 40_000],
      [85, 45_000],
      [94, 45_000],
      [95, 50_000],
      [99, 50_000],
      [100, 55_000],
    ] as const;

    for (const [pages, fee] of expected) {
      expect(pageSurcharge(pkg("hemat"), pages)).toBe(fee);
    }
  });

  it("ambang yang terdaftar memang berpola 10 lalu 5", () => {
    expect(PAGE_SURCHARGE_THRESHOLDS[0]).toBe(PAGE_LIMITS.freeUntil + 1);
    const gaps = PAGE_SURCHARGE_THRESHOLDS.slice(1).map(
      (value, index) => value - PAGE_SURCHARGE_THRESHOLDS[index],
    );
    expect(gaps).toEqual([10, 5, 10, 5, 10, 5, 10, 5, 10, 5]);
    // Tiap ambang menambah satu langkah biaya.
    expect(PAGE_SURCHARGE_THRESHOLDS.length * PAGE_FEE_STEP).toBe(55_000);
  });

  it("paket PPT tidak kena biaya halaman", () => {
    expect(pageSurcharge(pkg("ppt"), 100)).toBe(0);
    expect(pageSurcharge(pkg("ppt"), 10)).toBe(0);
  });

  it("jumlah halaman null (belum diisi) tidak menambah biaya", () => {
    expect(pageSurcharge(pkg("standar"), null)).toBe(0);
  });
});

describe("biaya kilat", () => {
  it("dihitung 50% dari harga paket", () => {
    expect(rushSurchargeAmount(pkg("hemat"))).toBe(10_000);
    expect(rushSurchargeAmount(pkg("standar"))).toBe(15_000);
    expect(rushSurchargeAmount(pkg("hemat"))).toBe(
      Math.round(pkg("hemat").price * RUSH_FEE_RATE),
    );
  });

  it("nol untuk paket yang tidak menyediakan kilat", () => {
    expect(rushSurchargeAmount(pkg("plus"))).toBe(0);
    expect(rushSurchargeAmount(pkg("ppt"))).toBe(0);
  });

  it("mengenali hari ini dan besok sebagai kilat, lusa bukan", () => {
    expect(isRushDeadline(RUSH_TODAY, TODAY)).toBe(true);
    expect(isRushDeadline(RUSH_TOMORROW, TODAY)).toBe(true);
    expect(isRushDeadline(NOT_RUSH, TODAY)).toBe(false);
    expect(isRushDeadline(NORMAL, TODAY)).toBe(false);
  });

  it("tenggat yang sudah lewat tetap dihitung kilat", () => {
    // Validasi tenggat menangani tanggal lewat; perhitungan harga tidak
    // boleh menyembunyikan biaya ketika itu terjadi.
    expect(isRushDeadline("2026-10-20", TODAY)).toBe(true);
  });

  it("tanggal tidak valid tidak dianggap kilat", () => {
    expect(isRushDeadline("", TODAY)).toBe(false);
    expect(isRushDeadline("bukan-tanggal", TODAY)).toBe(false);
  });
});

describe("computePricing: kasus batas yang diminta", () => {
  it("Hemat 20 halaman normal = Rp20.000", () => {
    expect(totalFor("hemat", 20)).toBe(20_000);
  });

  it("Hemat 24 halaman = Rp20.000", () => {
    expect(totalFor("hemat", 24)).toBe(20_000);
  });

  it("Hemat 25 halaman = Rp25.000", () => {
    expect(totalFor("hemat", 25)).toBe(25_000);
  });

  it("Hemat 34 halaman = Rp25.000", () => {
    expect(totalFor("hemat", 34)).toBe(25_000);
  });

  it("Hemat 35 halaman = Rp30.000", () => {
    expect(totalFor("hemat", 35)).toBe(30_000);
  });

  it("Hemat 40 halaman = Rp35.000", () => {
    expect(totalFor("hemat", 40)).toBe(35_000);
  });

  it("Hemat 50 halaman = Rp40.000", () => {
    expect(totalFor("hemat", 50)).toBe(40_000);
  });

  it("Hemat 55 halaman = Rp45.000", () => {
    expect(totalFor("hemat", 55)).toBe(45_000);
  });

  it("Hemat 28 halaman kilat = Rp35.000", () => {
    expect(totalFor("hemat", 28, RUSH_TOMORROW)).toBe(35_000);
  });

  it("Standar 25 halaman kilat = Rp50.000", () => {
    expect(totalFor("standar", 25, RUSH_TOMORROW)).toBe(50_000);
  });

  it("Plus 42 halaman normal = Rp75.000", () => {
    expect(totalFor("plus", 42)).toBe(75_000);
  });

  it("Plus dengan tenggat satu hari ditolak dengan saran yang jelas", () => {
    const error = errorFor("plus", 12, RUSH_TOMORROW);
    expect(error).toBe(rushUnavailableMessage(pkg("plus")));
    expect(error).toContain("Makalah Plus");
    expect(error).toContain("tenggat minimal 2 hari");
    expect(error).toContain("Hemat/Standar");
  });

  it("Plus dengan tenggat dua hari tetap diterima", () => {
    expect(totalFor("plus", 12, NOT_RUSH)).toBe(60_000);
  });

  it("PPT tidak kena biaya halaman meski 100 slide", () => {
    expect(totalFor("ppt", 100)).toBe(15_000);
    expect(totalFor("ppt", null)).toBe(15_000);
  });

  it("PPT menerima tenggat kilat tanpa biaya tambahan", () => {
    const result = computePricing(
      { package_id: "ppt", pages: 12, deadline: RUSH_TODAY },
      TODAY,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.pricing.rush).toBe(true);
    expect(result.pricing.rush_surcharge).toBe(0);
    expect(result.pricing.total).toBe(15_000);
  });

  it("Hemat hari ini dan besok memberi total yang sama", () => {
    expect(totalFor("hemat", 10, RUSH_TODAY)).toBe(30_000);
    expect(totalFor("hemat", 10, RUSH_TOMORROW)).toBe(30_000);
  });

  it("menolak paket yang tidak dikenal", () => {
    expect(errorFor("tidak-ada" as PackageId, 10)).toBe(
      "Paket yang dipilih tidak valid.",
    );
  });

  it("meminta jumlah halaman untuk paket yang kena biaya halaman", () => {
    expect(errorFor("hemat", null)).toContain("Jumlah halaman wajib diisi");
    expect(errorFor("standar", null)).toContain("Jumlah halaman wajib diisi");
    expect(errorFor("plus", null)).toContain("Jumlah halaman wajib diisi");
  });

  it("menolak jumlah halaman di atas batas dengan saran menghubungi admin", () => {
    const error = errorFor("hemat", PAGE_LIMITS.max + 1);
    expect(error).toBe(tooManyPagesMessage(pkg("hemat")));
    expect(error).toContain("maksimal 100");
    expect(error).toContain("hubungi kami lewat WhatsApp");
  });

  it("batas atas 100 halaman masih diterima", () => {
    expect(totalFor("hemat", PAGE_LIMITS.max)).toBe(75_000);
  });
});

describe("parsePages", () => {
  it("menerima angka bulat dan membuang spasi", () => {
    expect(parsePages("15", pkg("hemat"))).toEqual({ ok: true, value: 15 });
    expect(parsePages("  15 ", pkg("hemat"))).toEqual({ ok: true, value: 15 });
    expect(parsePages("", pkg("hemat"))).toEqual({ ok: true, value: null });
    expect(parsePages("   ", pkg("hemat"))).toEqual({ ok: true, value: null });
  });

  it("menolak teks bebas, nol, negatif, dan pecahan", () => {
    expect(parsePages("10-15 halaman", pkg("hemat")).ok).toBe(false);
    expect(parsePages("12,5", pkg("hemat")).ok).toBe(false);
    expect(parsePages("0", pkg("hemat")).ok).toBe(false);
    expect(parsePages("-5", pkg("hemat")).ok).toBe(false);
    expect(parsePages("1e3", pkg("hemat")).ok).toBe(false);
  });

  it("pesan kesalahan memakai satuan paket", () => {
    const slide = parsePages("abc", pkg("ppt"));
    const page = parsePages("abc", pkg("hemat"));
    expect(slide.ok).toBe(false);
    expect(page.ok).toBe(false);
    if (!slide.ok) expect(slide.error).toContain("Jumlah slide");
    if (!page.ok) expect(page.error).toContain("Jumlah halaman");
  });

  it("menolak angka di atas batas dengan pesan menghubungi admin", () => {
    const result = parsePages("101", pkg("hemat"));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBe(tooManyPagesMessage(pkg("hemat")));
  });

  it("menerima angka besar untuk PPT? tidak: batas berlaku untuk semua paket", () => {
    expect(parsePages("101", pkg("ppt")).ok).toBe(false);
    expect(parsePages("100", pkg("ppt"))).toEqual({ ok: true, value: 100 });
  });
});

describe("rincian yang disimpan", () => {
  it("selalu konsisten: total = base + halaman + kilat", () => {
    const result = computePricing(
      { package_id: "standar", pages: 28, deadline: RUSH_TOMORROW },
      TODAY,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { base_price, page_surcharge, rush_surcharge, total } = result.pricing;
    expect(base_price + page_surcharge + rush_surcharge).toBe(total);
    expect(result.pricing.pages).toBe(28);
    expect(result.pricing.rush).toBe(true);
  });

  it("menyimpan harga katalog saat perhitungan, bukan mengacu nanti", () => {
    const result = computePricing(
      { package_id: "hemat", pages: 10, deadline: NORMAL },
      TODAY,
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.pricing.base_price).toBe(pkg("hemat").price);
  });

  it("baris rincian hanya menampilkan komponen yang ditagih", () => {
    const plain = computePricing(
      { package_id: "hemat", pages: 10, deadline: NORMAL },
      TODAY,
    );
    expect(plain.ok).toBe(true);
    if (plain.ok) {
      expect(pricingRows(plain.pricing).map((row) => row.key)).toEqual(["base"]);
    }

    const full = computePricing(
      { package_id: "standar", pages: 28, deadline: RUSH_TODAY },
      TODAY,
    );
    expect(full.ok).toBe(true);
    if (full.ok) {
      expect(pricingRows(full.pricing).map((row) => row.key)).toEqual([
        "base",
        "pages",
        "rush",
      ]);
      expect(pricingRows(full.pricing)[1].label).toContain("28 halaman");
    }
  });

  it("RUSH_WINDOW_DAYS tetap 1 hari sesuai kesepakatan", () => {
    expect(RUSH_WINDOW_DAYS).toBe(1);
  });
});

describe("catatan harga paket untuk marketing", () => {
  // formatRupiah menyisipkan non-breaking space antara "Rp" dan angkanya.
  const plain = (values: string[]) =>
    values.map((value) => value.replace(/\u00A0/g, " "));

  it("menyebut batas halaman gratis dan opsi kilat untuk Hemat", () => {
    expect(plain(packagePricingNotes(pkg("hemat")))).toEqual([
      "Gratis sampai 24 halaman, lalu biaya tambahan bertahap +Rp 5.000.",
      "Opsi kilat (tenggat 1 hari atau kurang): +Rp 10.000.",
    ]);
  });

  it("menyebut harga flat untuk PPT dan larangan kilat untuk Plus", () => {
    expect(plain(packagePricingNotes(pkg("ppt")))).toEqual([
      "Harga flat, tidak tergantung jumlah slide.",
    ]);
    expect(plain(packagePricingNotes(pkg("plus")))).toEqual([
      "Gratis sampai 24 halaman, lalu biaya tambahan bertahap +Rp 5.000.",
      "Tidak tersedia untuk tenggat kilat (minimal 2 hari).",
    ]);
  });
});
