import { randomInt, timingSafeEqual } from "crypto";
import { getPaymentConfig } from "./payment-config";
import { getPaymentView, type PaymentView } from "./payment";
import { getPackage } from "./packages";
import type { Order, OrderPricing, OrderStatus } from "./types";

// Tanpa 0, O, 1, I supaya kode mudah dibacakan atau diketik.
export const TRACKING_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 6;
const PREFIX = "TK-";

export function generateTrackingCode(): string {
  let body = "";
  for (let index = 0; index < CODE_LENGTH; index += 1) {
    body += TRACKING_ALPHABET[randomInt(TRACKING_ALPHABET.length)];
  }
  return `${PREFIX}${body}`;
}

/**
 * Menerima "TK-7K3P9Q", "tk7k3p9q", atau "7k3p9q" lalu mengembalikan bentuk
 * kanonik. Mengembalikan null jika formatnya tidak mungkin menjadi kode.
 */
export function normalizeTrackingCode(input: string): string | null {
  const cleaned = input.replace(/[\s-]/g, "").toUpperCase();
  const body =
    cleaned.length === CODE_LENGTH + 2 && cleaned.startsWith("TK")
      ? cleaned.slice(2)
      : cleaned;

  if (body.length !== CODE_LENGTH) return null;
  if (![...body].every((char) => TRACKING_ALPHABET.includes(char))) return null;

  return `${PREFIX}${body}`;
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

export function phoneLast4(contact: string): string {
  return digitsOnly(contact).slice(-4);
}

export function phoneLast4Matches(contact: string, input: string): boolean {
  const given = digitsOnly(input);
  const expected = phoneLast4(contact);
  if (given.length !== 4 || expected.length !== 4) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/**
 * Membandingkan kode tersimpan dengan input secara timing-safe. Keduanya
 * dinormalisasi dulu agar "tk7k3p9q" tetap cocok dengan "TK-7K3P9Q".
 */
export function trackingCodeMatches(
  storedCode: string | null,
  input: string,
): boolean {
  const expected = storedCode ? normalizeTrackingCode(storedCode) : null;
  const given = normalizeTrackingCode(input);
  if (!expected || !given) return false;
  if (expected.length !== given.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(given));
}

export interface PublicOrderView {
  trackingCode: string;
  title: string;
  packageName: string;
  /** Satuan jumlah (halaman/slide) untuk menampilkan rincian. */
  pageUnit: string;
  deadline: string;
  price: number;
  /** Rincian harga saat pesanan dibuat; null untuk pesanan lama. */
  pricing: OrderPricing | null;
  status: OrderStatus;
  createdAt: string;
  revisionsQuota: number;
  revisionsUsed: number;
  paymentConfirmedAt: string | null;
  history: { status: OrderStatus; at: string }[];
  payment: PaymentView;
}

/**
 * Hanya field yang aman ditampilkan ke siapa pun yang sudah lolos verifikasi
 * kode + 4 digit WA. Instruksi, sumber, kontak, dan catatan tidak disertakan.
 */
export function toPublicOrderView(order: Order): PublicOrderView {
  return {
    trackingCode: order.tracking_code ?? "",
    title: order.title,
    packageName: getPackage(order.package_id)?.name ?? order.package_id,
    pageUnit: getPackage(order.package_id)?.pageUnit ?? "halaman",
    deadline: order.deadline,
    price: order.price,
    pricing: order.pricing,
    status: order.status,
    createdAt: order.created_at,
    revisionsQuota: order.revisions_quota,
    revisionsUsed: order.revisions_used,
    paymentConfirmedAt: order.payment_confirmed_at,
    history: order.history.map((event) => ({
      status: event.status,
      at: event.at,
    })),
    payment: getPaymentView(
      order,
      getPaymentConfig(),
      order.id.slice(0, 8).toUpperCase(),
    ),
  };
}
