import { describe, expect, it } from "vitest";
import {
  MAKALAH_PACKAGES,
  PACKAGES,
  activePromo,
  formatRupiah,
  getPackage,
  lowestPackagePrice,
} from "@/lib/packages";

describe("katalog paket", () => {
  it("memuat empat paket dengan id unik", () => {
    expect(PACKAGES).toHaveLength(4);
    expect(new Set(PACKAGES.map((pkg) => pkg.id)).size).toBe(4);
  });

  it("memakai harga dan kuota revisi final", () => {
    expect(getPackage("hemat")?.price).toBe(20_000);
    expect(getPackage("hemat")?.revisions).toBe(1);
    expect(getPackage("standar")?.price).toBe(30_000);
    expect(getPackage("standar")?.revisions).toBe(1);
    expect(getPackage("plus")?.price).toBe(60_000);
    expect(getPackage("plus")?.revisions).toBe(4);
    expect(getPackage("ppt")?.price).toBe(15_000);
    expect(getPackage("ppt")?.revisions).toBe(1);
  });

  it("menentukan harga terendah dari katalog, bukan teks tetap", () => {
    expect(lowestPackagePrice()).toBe(15_000);
    expect(lowestPackagePrice([getPackage("hemat")!, getPackage("plus")!])).toBe(
      20_000,
    );
  });

  it("hanya paket Hemat yang menampilkan promo harga coret", () => {
    const hemat = getPackage("hemat")!;
    expect(activePromo(hemat)).toEqual({
      enabled: true,
      label: "Harga perkenalan",
      compareAtPrice: 30_000,
    });
    for (const id of ["standar", "plus", "ppt"] as const) {
      expect(activePromo(getPackage(id)!)).toBeNull();
    }
  });

  it("promo tidak tampil saat sudah dimatikan atau harga coret tidak masuk akal", () => {
    const hemat = getPackage("hemat")!;
    expect(
      activePromo({ ...hemat, promo: { ...hemat.promo!, enabled: false } }),
    ).toBeNull();
    expect(
      activePromo({ ...hemat, promo: { ...hemat.promo!, compareAtPrice: 20_000 } }),
    ).toBeNull();
    expect(activePromo({ ...hemat, promo: undefined })).toBeNull();
  });

  it("harga promo tidak pernah dipakai untuk perhitungan: hanya price yang sah", () => {
    const hemat = getPackage("hemat")!;
    const promo = activePromo(hemat)!;
    expect(promo.compareAtPrice).toBeGreaterThan(hemat.price);
    // Harga coret adalah teks belaka; seluruh sistem membaca hemat.price.
    expect(hemat.price).toBe(20_000);
  });

  it("aturan biaya halaman dan kilat terdaftar per paket", () => {
    expect(getPackage("hemat")).toMatchObject({
      pagePricing: true,
      pageUnit: "halaman",
      rushPolicy: "surcharge",
    });
    expect(getPackage("standar")).toMatchObject({
      pagePricing: true,
      pageUnit: "halaman",
      rushPolicy: "surcharge",
    });
    expect(getPackage("plus")).toMatchObject({
      pagePricing: true,
      pageUnit: "halaman",
      rushPolicy: "unavailable",
    });
    expect(getPackage("ppt")).toMatchObject({
      pagePricing: false,
      pageUnit: "slide",
      rushPolicy: "none",
    });
  });

  it("mengembalikan undefined untuk paket yang tidak dikenal", () => {
    expect(getPackage("tidak-ada")).toBeUndefined();
    expect(getPackage("")).toBeUndefined();
  });

  it("memisahkan paket makalah dari paket PPT", () => {
    expect(MAKALAH_PACKAGES.map((pkg) => pkg.id)).toEqual([
      "hemat",
      "standar",
      "plus",
    ]);
  });

  it("memformat rupiah tanpa desimal", () => {
    expect(formatRupiah(20_000)).toContain("20.000");
    expect(formatRupiah(75_000)).toContain("75.000");
    expect(formatRupiah(20_000)).not.toContain(",00");
  });

  it("setiap paket punya fitur yang bisa ditampilkan", () => {
    for (const pkg of PACKAGES) {
      expect(pkg.features.length).toBeGreaterThan(0);
      expect(pkg.forWhom).toBeTruthy();
      expect(pkg.pageUnit).toBeTruthy();
    }
  });
});
