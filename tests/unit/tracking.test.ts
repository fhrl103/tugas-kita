import { describe, expect, it } from "vitest";
import {
  TRACKING_ALPHABET,
  generateTrackingCode,
  normalizeTrackingCode,
  phoneLast4,
  phoneLast4Matches,
  toPublicOrderView,
  trackingCodeMatches,
} from "@/lib/tracking";
import type { Order } from "@/lib/types";

function sampleOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: "00000000-0000-0000-0000-000000000001",
    tracking_code: "TK-7K3P9Q",
    created_at: "2026-01-01T00:00:00.000Z",
    package_id: "standar",
    title: "Pengaruh media sosial",
    deadline: "2026-02-01",
    client_name: "Rahma",
    client_contact: "081234567890",
    instructions: "Rubrik rahasia dosen",
    sources: "Sumber wajib internal",
    length: "12 halaman",
    notes: "Catatan privat",
    price: 50_000,
    pricing: null,
    status: "diproses",
    revisions_quota: 1,
    revisions_used: 0,
    payment_confirmed_at: null,
    half_sent_at: null,
    history: [
      { status: "baru", at: "2026-01-01T00:00:00.000Z", note: "Dibuat." },
      { status: "diproses", at: "2026-01-02T00:00:00.000Z", note: "Internal." },
    ],
    attachments: [],
    ...overrides,
  };
}

describe("generateTrackingCode", () => {
  it("menghasilkan format TK- + 6 karakter dari alfabet yang aman", () => {
    for (let index = 0; index < 200; index += 1) {
      const code = generateTrackingCode();
      expect(code).toMatch(/^TK-[A-Z2-9]{6}$/);
      expect(code.slice(3)).not.toMatch(/[01OI]/);
    }
  });

  it("alfabet tidak mengandung karakter yang ambigu", () => {
    for (const char of ["0", "O", "1", "I"]) {
      expect(TRACKING_ALPHABET).not.toContain(char);
    }
  });

  it("menghasilkan kode yang berbeda-beda", () => {
    const codes = new Set(
      Array.from({ length: 500 }, () => generateTrackingCode()),
    );
    expect(codes.size).toBeGreaterThan(495);
  });
});

describe("normalizeTrackingCode", () => {
  it("menerima bentuk kanonik", () => {
    expect(normalizeTrackingCode("TK-7K3P9Q")).toBe("TK-7K3P9Q");
  });

  it("tidak peka huruf besar/kecil, spasi, dan tanda hubung", () => {
    expect(normalizeTrackingCode("tk 7k3p-9q")).toBe("TK-7K3P9Q");
    expect(normalizeTrackingCode("7k3p9q")).toBe("TK-7K3P9Q");
    expect(normalizeTrackingCode("  tk-7k3p9q  ")).toBe("TK-7K3P9Q");
  });

  it("menolak panjang yang salah", () => {
    expect(normalizeTrackingCode("TK-7K3P9")).toBeNull();
    expect(normalizeTrackingCode("TK-7K3P9QX")).toBeNull();
    expect(normalizeTrackingCode("")).toBeNull();
  });

  it("menolak karakter di luar alfabet (0, O, 1, I)", () => {
    expect(normalizeTrackingCode("TK-0K3P9Q")).toBeNull();
    expect(normalizeTrackingCode("TK-O7K3PQ")).toBeNull();
    expect(normalizeTrackingCode("TK-7K3P1Q")).toBeNull();
    expect(normalizeTrackingCode("TK-7K3PIQ")).toBeNull();
  });

  it("menolak input yang mengandung karakter non-alfanumerik", () => {
    expect(normalizeTrackingCode("TK-7K3P<script>")).toBeNull();
    expect(normalizeTrackingCode("TK-7K3P'OR'1")).toBeNull();
  });
});

describe("phoneLast4Matches", () => {
  it("mengambil 4 digit terakhir dari nomor dengan format apa pun", () => {
    expect(phoneLast4("081234567890")).toBe("7890");
    expect(phoneLast4("+62 812-3456-7890")).toBe("7890");
  });

  it("cocok jika 4 digit sama walau format nomor berbeda", () => {
    expect(phoneLast4Matches("081234567890", "7890")).toBe(true);
    expect(phoneLast4Matches("081234567890", "7-8-9-0")).toBe(true);
  });

  it("menolak digit yang salah atau panjang yang tidak tepat", () => {
    expect(phoneLast4Matches("081234567890", "7891")).toBe(false);
    expect(phoneLast4Matches("081234567890", "789")).toBe(false);
    expect(phoneLast4Matches("081234567890", "78901")).toBe(false);
    expect(phoneLast4Matches("081234567890", "")).toBe(false);
  });
});

describe("trackingCodeMatches", () => {
  it("cocok untuk kode yang sama walau format input berbeda", () => {
    expect(trackingCodeMatches("TK-7K3P9Q", "TK-7K3P9Q")).toBe(true);
    expect(trackingCodeMatches("TK-7K3P9Q", "tk7k3p9q")).toBe(true);
    expect(trackingCodeMatches("TK-7K3P9Q", "7k3p9q")).toBe(true);
  });

  it("menolak kode lain, kode kosong, dan kode tanpa tracking", () => {
    expect(trackingCodeMatches("TK-7K3P9Q", "TK-7K3P9R")).toBe(false);
    expect(trackingCodeMatches("TK-7K3P9Q", "")).toBe(false);
    expect(trackingCodeMatches(null, "TK-7K3P9Q")).toBe(false);
    expect(trackingCodeMatches("bukan-kode", "TK-7K3P9Q")).toBe(false);
  });
});

describe("toPublicOrderView", () => {
  it("hanya menyertakan field yang aman ditampilkan publik", () => {
    const view = toPublicOrderView(sampleOrder());
    const serialized = JSON.stringify(view);

    expect(view.trackingCode).toBe("TK-7K3P9Q");
    expect(view.title).toBe("Pengaruh media sosial");
    expect(view.packageName).toBe("Makalah Standar");
    expect(view.status).toBe("diproses");
    expect(view.revisionsQuota).toBe(1);

    expect(serialized).not.toContain("Rubrik rahasia dosen");
    expect(serialized).not.toContain("Sumber wajib internal");
    expect(serialized).not.toContain("Catatan privat");
    expect(serialized).not.toContain("081234567890");
    expect(serialized).not.toContain("Rahma");
    expect(serialized).not.toContain("Internal.");
  });

  it("riwayat hanya memuat status dan waktu, tanpa catatan internal", () => {
    const view = toPublicOrderView(sampleOrder());
    expect(view.history).toEqual([
      { status: "baru", at: "2026-01-01T00:00:00.000Z" },
      { status: "diproses", at: "2026-01-02T00:00:00.000Z" },
    ]);
  });
});
