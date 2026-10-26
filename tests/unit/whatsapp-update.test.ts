import { describe, expect, it } from "vitest";
import {
  WHATSAPP_UPDATE_STATUSES,
  buildTrackingUrl,
  buildWhatsAppUpdateLink,
  buildWhatsAppUpdateMessage,
  isWhatsAppUpdateStatus,
  normalizeWhatsAppNumber,
  type WhatsAppUpdateContext,
} from "@/app/admin/_lib/whatsapp-update";

const context: WhatsAppUpdateContext = {
  clientName: "Rina",
  packageName: "Makalah Standar",
  trackingCode: "TK-7K3P9Q",
  trackingUrl: "https://tugaskita.example/lacak",
};

describe("normalizeWhatsAppNumber", () => {
  it.each([
    ["081234567890", "6281234567890"],
    ["+62 812-3456-7890", "6281234567890"],
    ["62 812 3456 7890", "6281234567890"],
    ["+62 (812) 3456.7890", "6281234567890"],
    [" 0812 3456 7890 ", "6281234567890"],
  ])("menormalkan %s menjadi %s", (input, expected) => {
    expect(normalizeWhatsAppNumber(input)).toBe(expected);
  });

  it.each(["", "12345", "0212345678", "+1 555 0100", "08abc1234567"])(
    "menolak nomor tidak valid %j",
    (input) => {
      expect(normalizeWhatsAppNumber(input)).toBeNull();
    },
  );
});

describe("buildWhatsAppUpdateLink", () => {
  it("membuat link wa.me tanpa tanda plus dengan pesan ter-encode", () => {
    const link = buildWhatsAppUpdateLink("+62 812-3456-7890", "diproses", context);
    expect(link).not.toBeNull();

    const url = new URL(link as string);
    expect(url.origin + url.pathname).toBe("https://wa.me/6281234567890");
    expect(url.searchParams.get("text")).toBe(
      buildWhatsAppUpdateMessage("diproses", context),
    );
  });

  it("mengembalikan null untuk nomor yang tidak valid", () => {
    expect(buildWhatsAppUpdateLink("12345", "diproses", context)).toBeNull();
  });
});

describe("buildWhatsAppUpdateMessage", () => {
  it.each(WHATSAPP_UPDATE_STATUSES)(
    "status %s memuat nama, paket, kode, dan link lacak",
    (status) => {
      const message = buildWhatsAppUpdateMessage(status, context);
      expect(message).toContain("Rina");
      expect(message).toContain("Makalah Standar");
      expect(message).toContain("TK-7K3P9Q");
      expect(message).toContain("https://tugaskita.example/lacak");
    },
  );

  it("setengah_jadi meminta pembayaran untuk dokumen lengkap", () => {
    const message = buildWhatsAppUpdateMessage("setengah_jadi", context);
    expect(message).toContain("sudah tersedia");
    expect(message).toContain(
      "Selesaikan pembayaran untuk mendapatkan dokumen lengkapnya",
    );
    expect(message).not.toContain("puas dengan draf");
  });

  it("selesai meminta ulasan dan izin menampilkan dengan nama disamarkan", () => {
    const message = buildWhatsAppUpdateMessage("selesai", context);
    expect(message).toContain("ulasan singkat");
    expect(message).toContain("nama disamarkan");
  });

  it("memakai sapaan Kak jika nama client kosong", () => {
    const message = buildWhatsAppUpdateMessage("dibayar", {
      ...context,
      clientName: "   ",
    });
    expect(message.startsWith("Halo Kak,")).toBe(true);
  });
});

describe("status yang mendapat tombol update", () => {
  it("hanya diproses, setengah_jadi, dibayar, dan selesai", () => {
    expect([...WHATSAPP_UPDATE_STATUSES]).toEqual([
      "diproses",
      "setengah_jadi",
      "dibayar",
      "selesai",
    ]);
    expect(isWhatsAppUpdateStatus("baru")).toBe(false);
    expect(isWhatsAppUpdateStatus("revisi")).toBe(false);
    expect(isWhatsAppUpdateStatus("dibatalkan")).toBe(false);
  });
});

describe("buildTrackingUrl", () => {
  it("membentuk URL lacak absolut dari origin", () => {
    expect(buildTrackingUrl("https://tugaskita.example/admin")).toBe(
      "https://tugaskita.example/lacak",
    );
  });

  it("menolak protokol selain http dan https", () => {
    expect(buildTrackingUrl("javascript:alert(1)")).toBeNull();
    expect(buildTrackingUrl("bukan-url")).toBeNull();
  });
});
