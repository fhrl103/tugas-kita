import type { OrderStatus } from "@/lib/types";
import { normalizeIndonesianPhone } from "@/lib/validation";

export const WHATSAPP_UPDATE_STATUSES = [
  "diproses",
  "setengah_jadi",
  "dibayar",
  "selesai",
] as const;

export type WhatsAppUpdateStatus =
  (typeof WHATSAPP_UPDATE_STATUSES)[number];

export interface WhatsAppUpdateContext {
  clientName: string;
  packageName: string;
  trackingCode: string;
  trackingUrl: string;
}

export function isWhatsAppUpdateStatus(
  status: OrderStatus,
): status is WhatsAppUpdateStatus {
  return (WHATSAPP_UPDATE_STATUSES as readonly OrderStatus[]).includes(status);
}

/**
 * Pesanan menyimpan nomor dalam bentuk 08xxxxxxxxxx. Untuk wa.me, nomor harus
 * memakai kode negara tanpa tanda plus.
 */
export function normalizeWhatsAppNumber(contact: string): string | null {
  const local = normalizeIndonesianPhone(contact.trim());
  return local ? `62${local.slice(1)}` : null;
}

export function buildWhatsAppUrl(
  contact: string,
  message: string,
): string | null {
  const number = normalizeWhatsAppNumber(contact);
  if (!number) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

export function buildTrackingUrl(origin: string): string | null {
  try {
    const url = new URL(origin);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return `${url.origin}/lacak`;
  } catch {
    return null;
  }
}

function greeting(context: WhatsAppUpdateContext): string {
  return `Halo ${context.clientName.trim() || "Kak"}`;
}

function footer(context: WhatsAppUpdateContext): string {
  return `\n\nPantau status pesanan: ${context.trackingUrl}\n\nTerima kasih.`;
}

/**
 * Semua template sengaja dikumpulkan di satu tempat supaya admin bisa
 * mengubah nada atau isi pesan tanpa menyentuh komponen halaman.
 */
const TEMPLATE_BUILDERS: Record<
  WhatsAppUpdateStatus,
  (context: WhatsAppUpdateContext) => string
> = {
  diproses: (context) =>
    `${greeting(context)}, pesanan ${context.packageName} dengan kode ${context.trackingCode} sedang kami kerjakan. Kami akan mengabari lagi setelah draf siap.${footer(context)}`,

  setengah_jadi: (context) =>
    `${greeting(context)}, draf setengah jadi untuk pesanan ${context.packageName} (${context.trackingCode}) sudah siap dilihat. Silakan cek drafnya dulu. Pembayaran dilakukan setelah Anda puas dengan draf tersebut.${footer(context)}`,

  dibayar: (context) =>
    `${greeting(context)}, pembayaran untuk pesanan ${context.packageName} (${context.trackingCode}) sudah kami terima. Pesanan akan kami lanjutkan ke tahap final.${footer(context)}`,

  selesai: (context) =>
    `${greeting(context)}, pesanan ${context.packageName} (${context.trackingCode}) sudah selesai. Boleh minta ulasan singkat? Jika berkenan, kami ingin menampilkannya di website dengan nama disamarkan.${footer(context)}`,
};

export function buildWhatsAppUpdateMessage(
  status: WhatsAppUpdateStatus,
  context: WhatsAppUpdateContext,
): string {
  return TEMPLATE_BUILDERS[status](context);
}

export function buildWhatsAppUpdateLink(
  contact: string,
  status: WhatsAppUpdateStatus,
  context: WhatsAppUpdateContext,
): string | null {
  return buildWhatsAppUrl(
    contact,
    buildWhatsAppUpdateMessage(status, context),
  );
}
