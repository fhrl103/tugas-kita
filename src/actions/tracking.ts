"use server";

import { recordAuthEvent } from "@/lib/audit";
import { getOrderByTrackingCode } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { getRequestMeta } from "@/lib/request";
import {
  normalizeTrackingCode,
  phoneLast4Matches,
  toPublicOrderView,
  type PublicOrderView,
} from "@/lib/tracking";

export type TrackingState = {
  error?: string;
  order?: PublicOrderView;
};

// Pesan gagal dibuat sama untuk semua kegagalan agar tidak bisa dipakai
// untuk menebak kode atau mencari tahu apakah sebuah kode ada.
const NOT_FOUND_MESSAGE =
  "Kode atau 4 digit WhatsApp tidak cocok. Periksa kembali.";

const IP_LIMIT = 10;
const IP_WINDOW_SECONDS = 15 * 60;
const CODE_LIMIT = 20;
const CODE_WINDOW_SECONDS = 60 * 60;

export async function trackOrderAction(
  _prevState: TrackingState,
  formData: FormData,
): Promise<TrackingState> {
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
      "Batas pencarian pesanan per IP tercapai.",
      userAgent,
    );
    return {
      error: "Terlalu sering mencari. Coba lagi beberapa menit lagi.",
    };
  }

  const code = normalizeTrackingCode(String(formData.get("code") ?? ""));
  const phone = String(formData.get("phone_last4") ?? "");

  if (!code || !/^\d{4}$/.test(phone.replace(/\D/g, ""))) {
    return { error: NOT_FOUND_MESSAGE };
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
      "Batas pencarian untuk satu kode tercapai.",
      userAgent,
    );
    return {
      error: "Terlalu sering mencari. Coba lagi beberapa menit lagi.",
    };
  }

  const order = await getOrderByTrackingCode(code);
  if (!order || !phoneLast4Matches(order.client_contact, phone)) {
    await recordAuthEvent(
      "tracking_failed",
      ipHash,
      "Pencarian pesanan tidak cocok.",
      userAgent,
    );
    return { error: NOT_FOUND_MESSAGE };
  }

  return { order: toPublicOrderView(order) };
}
