import { describe, expect, it } from "vitest";
import {
  NEXT_STATUSES,
  PUBLIC_FLOW,
  STATUS_META,
  STATUS_ORDER,
} from "@/lib/status";
import type { OrderStatus } from "@/lib/types";

describe("alur status pesanan", () => {
  it("hanya mengizinkan transisi yang ditentukan", () => {
    expect(NEXT_STATUSES.baru).toEqual(["diproses", "dibatalkan"]);
    expect(NEXT_STATUSES.diproses).toEqual(["setengah_jadi", "dibatalkan"]);
    expect(NEXT_STATUSES.setengah_jadi).toEqual(["dibayar", "dibatalkan"]);
    expect(NEXT_STATUSES.dibayar).toEqual(["revisi", "selesai"]);
    expect(NEXT_STATUSES.revisi).toEqual(["selesai"]);
  });

  it("menjadikan selesai dan dibatalkan sebagai status akhir", () => {
    expect(NEXT_STATUSES.selesai).toEqual([]);
    expect(NEXT_STATUSES.dibatalkan).toEqual([]);
  });

  it("menyediakan metadata lengkap untuk semua status", () => {
    for (const status of STATUS_ORDER) {
      expect(STATUS_META[status].label).toBeTruthy();
      expect(STATUS_META[status].short).toBeTruthy();
      expect(STATUS_META[status].description).toBeTruthy();
      expect(STATUS_META[status].tone).toBeTruthy();
    }
  });

  it("tidak menampilkan status dibatalkan di alur publik", () => {
    expect(PUBLIC_FLOW).toEqual([
      "baru",
      "diproses",
      "setengah_jadi",
      "dibayar",
      "revisi",
      "selesai",
    ]);
    expect(PUBLIC_FLOW).not.toContain("dibatalkan" as OrderStatus);
  });
});
