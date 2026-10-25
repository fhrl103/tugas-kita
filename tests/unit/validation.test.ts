import { describe, expect, it } from "vitest";
import {
  ORDER_LIMITS,
  cleanText,
  normalizeIndonesianPhone,
  validateDeadline,
  validateOrderFields,
  type RawOrderFields,
} from "@/lib/validation";

// 25 Okt 2026 pukul 10:00 WIB (03:00 UTC).
const NOW = new Date("2026-10-25T03:00:00.000Z");

function raw(overrides: Partial<RawOrderFields> = {}): RawOrderFields {
  return {
    package_id: "standar",
    title: "Pengaruh media sosial",
    deadline: "2026-12-31",
    client_name: "Rahma",
    client_contact: "081234567890",
    instructions: "Format sesuai pedoman kampus.",
    sources: "",
    length: "12 halaman",
    notes: "",
    ...overrides,
  };
}

function expectError(result: ReturnType<typeof validateOrderFields>): string {
  if (result.ok) throw new Error("expected validation error");
  return result.error;
}

describe("cleanText", () => {
  it("membuang karakter kontrol dan merapikan spasi di mode satu baris", () => {
    expect(cleanText("  Judul \u0000  dengan\t\tspasi\n ganda  ")).toBe(
      "Judul dengan spasi ganda",
    );
  });

  it("mempertahankan baris baru di mode multiline", () => {
    expect(cleanText("baris 1\r\nbaris 2\n\n\n\nbaris 3", true)).toBe(
      "baris 1\nbaris 2\n\nbaris 3",
    );
  });
});

describe("normalizeIndonesianPhone", () => {
  it("menerima format 08, 628, dan +628 lalu menyeragamkan ke 08", () => {
    expect(normalizeIndonesianPhone("081234567890")).toBe("081234567890");
    expect(normalizeIndonesianPhone("6281234567890")).toBe("081234567890");
    expect(normalizeIndonesianPhone("+62 812-3456-7890")).toBe("081234567890");
    expect(normalizeIndonesianPhone("0812.3456.7890")).toBe("081234567890");
  });

  it("menolak nomor yang bukan seluler Indonesia atau tidak lengkap", () => {
    expect(normalizeIndonesianPhone("abc")).toBeNull();
    expect(normalizeIndonesianPhone("0212345678")).toBeNull();
    expect(normalizeIndonesianPhone("0812")).toBeNull();
    expect(normalizeIndonesianPhone("08123456789012345")).toBeNull();
    expect(normalizeIndonesianPhone("081234<script>")).toBeNull();
  });
});

describe("validateDeadline", () => {
  it("menerima tanggal yang valid di masa depan", () => {
    expect(validateDeadline("2026-11-01", NOW)).toEqual({
      ok: true,
      value: "2026-11-01",
    });
  });

  it("menolak tanggal yang tidak ada di kalender", () => {
    expect(validateDeadline("2026-02-30", NOW).ok).toBe(false);
    expect(validateDeadline("2026-13-01", NOW).ok).toBe(false);
    expect(validateDeadline("2026-1-5", NOW).ok).toBe(false);
  });

  it("menolak tenggat yang sudah lewat menurut WIB", () => {
    expect(validateDeadline("2026-10-24", NOW).ok).toBe(false);
  });

  it("menerima hari ini menurut WIB", () => {
    expect(validateDeadline("2026-10-25", NOW).ok).toBe(true);
  });

  it("menolak tenggat lebih dari 1 tahun ke depan", () => {
    expect(validateDeadline("2027-10-25", NOW).ok).toBe(true);
    const error = validateDeadline("2027-10-26", NOW);
    expect(error.ok).toBe(false);
  });
});

describe("validateOrderFields", () => {
  it("menerima input yang benar dan mengembalikan nilai yang sudah dinormalisasi", () => {
    const result = validateOrderFields(
      raw({
        title: "  Judul   uji ",
        client_contact: "+62 812-3456-7890",
      }),
      NOW,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.title).toBe("Judul uji");
    expect(result.value.client_contact).toBe("081234567890");
    expect(result.value.package_id).toBe("standar");
  });

  it("menolak paket yang tidak dikenal", () => {
    expect(
      expectError(validateOrderFields(raw({ package_id: "tidak-ada" }), NOW)),
    ).toBe("Paket yang dipilih tidak valid.");
  });

  it("menolak judul kosong dan judul yang terlalu panjang", () => {
    expect(expectError(validateOrderFields(raw({ title: "   " }), NOW))).toBe(
      "Judul atau topik wajib diisi.",
    );
    expect(
      expectError(
        validateOrderFields(
          raw({ title: "a".repeat(ORDER_LIMITS.title + 1) }),
          NOW,
        ),
      ),
    ).toBe(`Judul maksimal ${ORDER_LIMITS.title} karakter.`);
  });

  it("menerima judul tepat di batas", () => {
    expect(
      validateOrderFields(
        raw({ title: "a".repeat(ORDER_LIMITS.title) }),
        NOW,
      ).ok,
    ).toBe(true);
  });

  it("menghitung karakter per code point, bukan per unit UTF-16", () => {
    // Emoji adalah dua unit UTF-16 tapi satu code point.
    const exact = "😀".repeat(ORDER_LIMITS.title);
    expect(validateOrderFields(raw({ title: exact }), NOW).ok).toBe(true);
    expect(
      validateOrderFields(raw({ title: `${exact}x` }), NOW).ok,
    ).toBe(false);
  });

  it("menolak instruksi dan sumber yang melewati batas", () => {
    const longText = "x".repeat(ORDER_LIMITS.instructions + 1);
    expect(
      expectError(validateOrderFields(raw({ instructions: longText }), NOW)),
    ).toContain("Instruksi dosen maksimal");

    expect(
      expectError(
        validateOrderFields(
          raw({ sources: "x".repeat(ORDER_LIMITS.sources + 1) }),
          NOW,
        ),
      ),
    ).toContain("Sumber wajib maksimal");
  });

  it("menolak nomor WA tidak valid dengan pesan yang jelas", () => {
    const message =
      "Nomor WhatsApp tidak valid. Gunakan format 08xxxxxxxxxx.";
    expect(
      expectError(validateOrderFields(raw({ client_contact: "bukan-nomor" }), NOW)),
    ).toBe(message);
    expect(
      expectError(validateOrderFields(raw({ client_contact: "" }), NOW)),
    ).toContain("Nomor WhatsApp wajib diisi");
  });

  it("menolak tenggat kosong atau tidak valid", () => {
    expect(
      expectError(validateOrderFields(raw({ deadline: "" }), NOW)),
    ).toBe("Tenggat waktu wajib diisi.");
    expect(
      expectError(validateOrderFields(raw({ deadline: "bukan-tanggal" }), NOW)),
    ).toBe("Format tenggat waktu tidak valid.");
  });

  it("membuang karakter kontrol dari semua field teks", () => {
    const result = validateOrderFields(
      raw({ client_name: "Rah\u0007ma", notes: "catatan\u0000" }),
      NOW,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.client_name).toBe("Rahma");
    expect(result.value.notes).toBe("catatan");
  });
});
