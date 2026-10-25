"use server";

import { redirect } from "next/navigation";
import { recordAuthEvent } from "@/lib/audit";
import { getOrder } from "@/lib/db";
import { grantOrderAccess, isOrderId } from "@/lib/order-access";
import { checkRateLimit } from "@/lib/rate-limit";
import { getRequestMeta } from "@/lib/request";
import {
  normalizeTrackingCode,
  phoneLast4Matches,
  trackingCodeMatches,
} from "@/lib/tracking";

export type OrderAccessState = { error?: string };

// Pesan gagal sama untuk semua kegagalan agar tidak bisa dipakai menebak
// kode pesanan atau mencari tahu apakah sebuah id pesanan ada.
const NOT_VERIFIED_MESSAGE =
  "Kode pesanan atau 4 digit WhatsApp tidak cocok. Periksa kembali.";

const IP_LIMIT = 10;
const IP_WINDOW_SECONDS = 15 * 60;
const CODE_LIMIT = 20;
const CODE_WINDOW_SECONDS = 60 * 60;

/**
 * Membuka halaman detail pesanan hanya untuk pemiliknya: kode pelacakan harus
 * cocok dengan pesanan pada id tersebut dan 4 digit terakhir WhatsApp harus
 * benar. Id pesanan di URL saja tidak cukup.
 */
export async function verifyOrderAccessAction(
  _prevState: OrderAccessState,
  formData: FormData,
): Promise<OrderAccessState> {
  const orderId = String(formData.get("order_id") ?? "");
  const { ipHash, userAgent } = await getRequestMeta();

  const ipRate = await checkRateLimit(
    `track-ip:${ipHash}`,
    IP_LIMIT,
    IP_WINDOW_SECONDS,
  );
  if (!ipRate.allowed) {
    await recordAuthEvent(
      "tracking_blocked",
      ipHash,
      "Batas verifikasi akses pesanan per IP tercapai.",
      userAgent,
    );
    return {
      error: "Terlalu sering mencoba. Coba lagi beberapa menit lagi.",
    };
  }

  const code = normalizeTrackingCode(String(formData.get("code") ?? ""));
  const phone = String(formData.get("phone_last4") ?? "").replace(/\D/g, "");

  if (!isOrderId(orderId) || !code || !/^\d{4}$/.test(phone)) {
    return { error: NOT_VERIFIED_MESSAGE };
  }

  const codeRate = await checkRateLimit(
    `track-code:${code}`,
    CODE_LIMIT,
    CODE_WINDOW_SECONDS,
  );
  if (!codeRate.allowed) {
    await recordAuthEvent(
      "tracking_blocked",
      ipHash,
      "Batas verifikasi untuk satu kode pesanan tercapai.",
      userAgent,
    );
    return {
      error: "Terlalu sering mencoba. Coba lagi beberapa menit lagi.",
    };
  }

  const order = await getOrder(orderId);
  if (
    !order ||
    !trackingCodeMatches(order.tracking_code, code) ||
    !phoneLast4Matches(order.client_contact, phone)
  ) {
    await recordAuthEvent(
      "tracking_failed",
      ipHash,
      "Verifikasi akses pesanan gagal.",
      userAgent,
    );
    return { error: NOT_VERIFIED_MESSAGE };
  }

  const granted = await grantOrderAccess(order.id);
  if (!granted) {
    // Tanpa SESSION_SECRET yang valid akses tidak pernah dibuka.
    return { error: "Verifikasi sedang tidak tersedia." };
  }

  redirect(`/pesan/${order.id}`);
}
