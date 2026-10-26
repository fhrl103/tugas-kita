import type { OrderStatus } from "./types";
import type { PaymentConfig } from "./payment-config";
import { formatRupiah, getPackage } from "./packages";
import { normalizeIndonesianPhone } from "./validation";

export type PaymentView =
  | { kind: "hidden" }
  | { kind: "received" }
  | {
      kind: "instructions";
      amountLabel: string;
      bankName: string | null;
      bankAccount: string | null;
      accountName: string | null;
      proofHref: string | null;
      unavailableReason: string | null;
    };

export interface PaymentOrderInput {
  status: OrderStatus;
  price: number;
  package_id: string;
  tracking_code: string | null;
  payment_confirmed_at: string | null;
}

const RECEIVED_STATUSES: OrderStatus[] = ["dibayar", "revisi", "selesai"];

/**
 * Menentukan apa yang ditampilkan di bagian pembayaran. Hanya status
 * setengah_jadi yang menampilkan instruksi; status setelah pembayaran cukup
 * keterangan singkat; status lain tidak menampilkan apa pun.
 */
export function getPaymentView(
  order: PaymentOrderInput,
  config: PaymentConfig,
  shortId: string,
): PaymentView {
  if (order.payment_confirmed_at || RECEIVED_STATUSES.includes(order.status)) {
    return { kind: "received" };
  }
  if (order.status !== "setengah_jadi") return { kind: "hidden" };

  return {
    kind: "instructions",
    amountLabel: formatRupiah(order.price),
    bankName: config.bankName,
    bankAccount: config.bankAccount,
    accountName: config.accountName,
    proofHref: buildPaymentProofUrl(order, config, shortId),
    unavailableReason: config.configured
      ? null
      : "Informasi pembayaran belum tersedia. Silakan hubungi kami lewat WhatsApp.",
  };
}

/**
 * Nominal selalu diambil dari pesanan yang tersimpan (harga saat dibuat),
 * bukan dari input browser.
 */
export function buildPaymentProofMessage(
  order: PaymentOrderInput,
  shortId: string,
): string {
  const pkgName = getPackage(order.package_id)?.name ?? order.package_id;
  const code = order.tracking_code ?? "-";
  return [
    `Halo TugasKita, saya ingin mengirim bukti transfer untuk pesanan ${code} (#${shortId}).`,
    "",
    `Paket: ${pkgName}`,
    `Nominal: ${formatRupiah(order.price)}`,
    "",
    "Bukti transfer terlampir.",
  ].join("\n");
}

export function buildPaymentProofUrl(
  order: PaymentOrderInput,
  config: PaymentConfig,
  shortId: string,
): string | null {
  const number = toWaNumber(config.adminWhatsApp);
  if (!number) return null;
  const message = buildPaymentProofMessage(order, shortId);
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

/** Nomor admin boleh ditulis 08…, 62…, atau +62…; wa.me butuh 62… tanpa plus. */
export function toWaNumber(value: string | null): string | null {
  if (!value) return null;
  const local = normalizeIndonesianPhone(value);
  return local ? `62${local.slice(1)}` : null;
}
