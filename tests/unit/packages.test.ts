import { describe, expect, it } from "vitest";
import {
  MAKALAH_PACKAGES,
  PACKAGES,
  formatRupiah,
  getPackage,
} from "@/lib/packages";

describe("katalog paket", () => {
  it("memuat empat paket dengan id unik", () => {
    expect(PACKAGES).toHaveLength(4);
    expect(new Set(PACKAGES.map((pkg) => pkg.id)).size).toBe(4);
  });

  it("memakai harga dan kuota revisi final", () => {
    expect(getPackage("hemat")?.price).toBe(30_000);
    expect(getPackage("hemat")?.revisions).toBe(1);
    expect(getPackage("standar")?.price).toBe(50_000);
    expect(getPackage("standar")?.revisions).toBe(1);
    expect(getPackage("plus")?.price).toBe(75_000);
    expect(getPackage("plus")?.revisions).toBe(4);
    expect(getPackage("ppt")?.price).toBe(30_000);
    expect(getPackage("ppt")?.revisions).toBe(1);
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
    expect(formatRupiah(30_000)).toContain("30.000");
    expect(formatRupiah(75_000)).toContain("75.000");
    expect(formatRupiah(30_000)).not.toContain(",00");
  });

  it("setiap paket punya fitur yang bisa ditampilkan", () => {
    for (const pkg of PACKAGES) {
      expect(pkg.features.length).toBeGreaterThan(0);
      expect(pkg.forWhom).toBeTruthy();
    }
  });
});
