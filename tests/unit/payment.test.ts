import { describe, expect, it } from "vitest";
import { getPaymentConfig } from "@/lib/payment-config";
import {
  buildPaymentProofMessage,
  getPaymentView,
  toWaNumber,
  type PaymentOrderInput,
} from "@/lib/payment";
import type { OrderStatus } from "@/lib/types";

const fullEnv: Record<string, string | undefined> = {
  BANK_NAME: "BCA",
  BANK_ACCOUNT: "1234567890",
  ACCOUNT_NAME: "Fahrul",
  WHATSAPP_NUMBER: "0812-3456-7890",
};

const emptyEnv: Record<string, string | undefined> = {};

const configured = getPaymentConfig(fullEnv);
const unconfigured = getPaymentConfig(emptyEnv);

function order(overrides: Partial<PaymentOrderInput> = {}): PaymentOrderInput {
  return {
    status: "setengah_jadi",
    price: 50_000,
    package_id: "standar",
    tracking_code: "TK-7K3P9Q",
    payment_confirmed_at: null,
    ...overrides,
  };
}

describe("getPaymentConfig", () => {
  it("membaca semua field dari environment", () => {
    expect(configured).toEqual({
      bankName: "BCA",
      bankAccount: "1234567890",
      accountName: "Fahrul",
      adminWhatsApp: "0812-3456-7890",
      missing: [],
      configured: true,
    });
  });

  it("tidak memakai nilai cadangan palsu saat env kosong", () => {
    expect(unconfigured.bankName).toBeNull();
    expect(unconfigured.bankAccount).toBeNull();
    expect(unconfigured.accountName).toBeNull();
    expect(unconfigured.adminWhatsApp).toBeNull();
    expect(unconfigured.configured).toBe(false);
    expect(unconfigured.missing).toEqual([
      "BANK_NAME",
      "BANK_ACCOUNT",
      "ACCOUNT_NAME",
      "WHATSAPP_NUMBER",
    ]);
  });

  it("menganggap spasi saja sebagai belum diisi", () => {
    const config = getPaymentConfig({
      ...fullEnv,
      BANK_ACCOUNT: "   ",
    });
    expect(config.configured).toBe(false);
    expect(config.missing).toEqual(["BANK_ACCOUNT"]);
  });
});

describe("getPaymentView per status", () => {
  it.each<OrderStatus>(["baru", "diproses", "dibatalkan"])(
    "status %s tidak menampilkan bagian pembayaran",
    (status) => {
      expect(
        getPaymentView(order({ status }), configured, "ABCD1234"),
      ).toEqual({ kind: "hidden" });
    },
  );

  it("setengah_jadi menampilkan instruksi lengkap", () => {
    const view = getPaymentView(order(), configured, "ABCD1234");
    expect(view.kind).toBe("instructions");
    if (view.kind !== "instructions") return;
    expect(view.amountLabel.replace(/\u00A0/g, "")).toBe("Rp50.000");
    expect(view.bankName).toBe("BCA");
    expect(view.bankAccount).toBe("1234567890");
    expect(view.accountName).toBe("Fahrul");
    expect(view.unavailableReason).toBeNull();
    expect(view.proofHref).toMatch(/^https:\/\/wa\.me\/6281234567890\?text=/);
  });

  it.each<OrderStatus>(["dibayar", "revisi", "selesai"])(
    "status %s hanya menampilkan keterangan pembayaran diterima",
    (status) => {
      expect(
        getPaymentView(order({ status }), configured, "ABCD1234"),
      ).toEqual({ kind: "received" });
    },
  );

  it("payment_confirmed_at terisi juga menampilkan keterangan diterima", () => {
    expect(
      getPaymentView(
        order({
          status: "setengah_jadi",
          payment_confirmed_at: "2026-10-25T10:00:00.000Z",
        }),
        configured,
        "ABCD1234",
      ),
    ).toEqual({ kind: "received" });
  });
});

describe("konfigurasi belum lengkap", () => {
  it("tetap menampilkan bagian dengan pesan aman dan tanpa rekening", () => {
    const view = getPaymentView(order(), unconfigured, "ABCD1234");
    expect(view.kind).toBe("instructions");
    if (view.kind !== "instructions") return;
    expect(view.bankAccount).toBeNull();
    expect(view.proofHref).toBeNull();
    expect(view.unavailableReason).toContain("belum tersedia");
  });

  it("nomor admin tidak valid menghilangkan tombol WA", () => {
    const config = getPaymentConfig({
      ...fullEnv,
      WHATSAPP_NUMBER: "12345",
    });
    const view = getPaymentView(order(), config, "ABCD1234");
    expect(view.kind === "instructions" && view.proofHref).toBeNull();
  });
});

describe("nominal berasal dari pesanan", () => {
  it("memakai harga tersimpan, bukan harga katalog", () => {
    const view = getPaymentView(
      order({ price: 30_000, package_id: "standar" }),
      configured,
      "ABCD1234",
    );
    expect(view.kind).toBe("instructions");
    if (view.kind === "instructions") {
      expect(view.amountLabel.replace(/\u00A0/g, "")).toBe("Rp30.000");
    }
  });
});

describe("buildPaymentProofMessage", () => {
  it("memuat kode pelacakan, paket, dan nominal", () => {
    const message = buildPaymentProofMessage(order(), "ABCD1234");
    expect(message).toContain("TK-7K3P9Q");
    expect(message).toContain("#ABCD1234");
    expect(message).toContain("Paket: Makalah Standar");
    expect(message).toContain("Nominal: Rp");
    expect(message).toContain("50.000");
    expect(message).toContain("Bukti transfer terlampir.");
  });

  it("memakai strip jika kode pelacakan belum ada", () => {
    const message = buildPaymentProofMessage(
      order({ tracking_code: null }),
      "ABCD1234",
    );
    expect(message).toContain("pesanan - (#ABCD1234)");
  });
});

describe("toWaNumber", () => {
  it.each([
    ["081234567890", "6281234567890"],
    ["+62 812-3456-7890", "6281234567890"],
    ["62 812 3456 7890", "6281234567890"],
    ["  0812.3456.7890 ", "6281234567890"],
  ])("menormalkan %s", (input, expected) => {
    expect(toWaNumber(input)).toBe(expected);
  });

  it("menolak nilai kosong dan nomor non-Indonesia", () => {
    expect(toWaNumber(null)).toBeNull();
    expect(toWaNumber("")).toBeNull();
    expect(toWaNumber("+1 555 0100")).toBeNull();
  });
});
