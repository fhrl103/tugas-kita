import { deadlineMarker } from "./admin-insights";
import { isIsoCalendarDate, jakartaDate } from "./dates";
import { formatRupiah, getPackage } from "./packages";
import type { Order } from "./types";

// Notifikasi Telegram untuk admin saat ada pesanan baru. Semua fungsi di sini
// best-effort: pesanan tetap tersimpan walau Telegram tidak dikonfigurasi,
// lambat, atau menolak pesan.
//
// Pesan sengaja tidak memuat nama maupun nomor kontak client. Data itu tetap
// di balik login admin; notifikasi hanya memberi sinyal "ada pesanan baru"
// beserta tautan ke halaman detail.

export const TELEGRAM_API_BASE = "https://api.telegram.org";
export const TELEGRAM_TIMEOUT_MS = 5_000;

/** Judul dipotong supaya satu pesan tetap ringkas dan mudah dibaca di ponsel. */
export const NOTIFICATION_TITLE_MAX = 80;

export interface TelegramConfig {
  token: string;
  chatId: string;
  apiBase: string;
  /** Basis URL aplikasi untuk tombol detail; null kalau APP_URL kosong. */
  appUrl: string | null;
}

/**
 * Membaca konfigurasi dari environment. Mengembalikan null kalau token atau
 * chat ID belum diisi, sehingga fitur ini otomatis nonaktif di development.
 */
export function readTelegramConfig(
  env: Record<string, string | undefined> = process.env,
): TelegramConfig | null {
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chatId) return null;

  const apiBase = (env.TELEGRAM_API_BASE?.trim() || TELEGRAM_API_BASE).replace(
    /\/+$/,
    "",
  );
  const appUrl = env.APP_URL?.trim().replace(/\/+$/, "") || null;

  return { token, chatId, apiBase, appUrl };
}

export interface OrderNotification {
  text: string;
  /** URL tombol "Buka detail pesanan"; null kalau APP_URL tidak diisi. */
  buttonUrl: string | null;
}

type NotifiableOrder = Pick<
  Order,
  "id" | "package_id" | "title" | "deadline" | "price" | "pricing" | "status"
> & { length?: string };

function shortOrderId(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

/** "2026-10-29" -> "29 Okt 2026"; tanggal rusak ditampilkan apa adanya. */
function formatDeadline(isoDate: string): string {
  if (!isIsoCalendarDate(isoDate)) return isoDate || "tidak diketahui";

  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${isoDate}T00:00:00Z`));
}

function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function formatTitle(title: string): string {
  const clean = oneLine(title);
  if (clean.length <= NOTIFICATION_TITLE_MAX) return clean;
  return `${clean.slice(0, NOTIFICATION_TITLE_MAX).trimEnd()}…`;
}

/** Jumlah halaman/slide; pesanan lama memakai field teks `length`. */
function pagesLine(order: NotifiableOrder): string | null {
  const unit = getPackage(order.package_id)?.pageUnit ?? "halaman";
  const pages = order.pricing?.pages;
  if (typeof pages === "number" && Number.isFinite(pages)) {
    return `Halaman: ${pages} ${unit}`;
  }

  const legacy = order.length ? oneLine(order.length) : "";
  if (legacy) return `Halaman: ${legacy}`;
  return null;
}

function rushLine(order: NotifiableOrder): string {
  if (!order.pricing) {
    return "Kilat: tidak diketahui (pesanan tanpa rincian harga)";
  }

  if (!order.pricing.rush) return "Kilat: tidak";

  const surcharge = order.pricing.rush_surcharge;
  return surcharge > 0
    ? `Kilat: ya (+${formatRupiah(surcharge)})`
    : "Kilat: ya";
}

/**
 * Menyusun teks notifikasi. Tanpa `parse_mode`, jadi karakter seperti `<` atau
 * `_` pada judul tidak perlu di-escape dan tidak bisa merusak pesan.
 */
export function buildOrderNotification(
  order: NotifiableOrder,
  options: { todayIso?: string; appUrl?: string | null } = {},
): OrderNotification {
  const todayIso = options.todayIso ?? jakartaDate(new Date());
  const marker = deadlineMarker(order, todayIso);

  const deadlineText = formatDeadline(order.deadline);
  const deadline = marker
    ? `${deadlineText} · ${marker.label}`
    : deadlineText;

  const lines = [
    `🆕 Pesanan baru #${shortOrderId(order.id)}`,
    "",
    `Paket: ${getPackage(order.package_id)?.name ?? order.package_id}`,
    `Judul: ${formatTitle(order.title)}`,
    `Tenggat: ${deadline}`,
  ];

  const pages = pagesLine(order);
  if (pages) lines.push(pages);

  lines.push(
    `Total: ${formatRupiah(order.price)}`,
    rushLine(order),
  );

  const appUrl = options.appUrl?.replace(/\/+$/, "");
  return {
    text: lines.join("\n"),
    buttonUrl: appUrl ? `${appUrl}/admin/orders/${order.id}` : null,
  };
}

export type FetchLike = (
  url: string,
  init: RequestInit,
) => Promise<Response>;

export interface SendOrderNotificationOptions {
  env?: Record<string, string | undefined>;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  now?: Date;
  logger?: { error: (...args: unknown[]) => void };
}

async function telegramErrorDetail(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { description?: unknown };
    if (typeof payload.description === "string") {
      return payload.description.slice(0, 200);
    }
  } catch {
    // Body bukan JSON; cukup laporkan status HTTP-nya.
  }
  return "";
}

function errorMessage(
  error: unknown,
  timeoutMs: number,
  token: string,
): string {
  const raw =
    error instanceof Error
      ? error.name === "AbortError"
        ? `timeout ${timeoutMs}ms`
        : error.message
      : String(error);

  // Jangan pernah menuliskan token bot ke log, termasuk kalau pesan error
  // dari runtime kebetulan memuat URL request.
  return raw.split(token).join("[token]");
}

/**
 * Mengirim notifikasi pesanan baru. Tidak pernah melempar error dan tidak
 * menahan respons pembuatan pesanan kalau dipanggil lewat `after()`.
 *
 * @returns true kalau Telegram menerima pesan, false kalau dilewati/gagal.
 */
export async function sendOrderNotification(
  order: Order,
  options: SendOrderNotificationOptions = {},
): Promise<boolean> {
  const {
    env = process.env,
    fetchImpl,
    timeoutMs = TELEGRAM_TIMEOUT_MS,
    now = new Date(),
    logger = console,
  } = options;

  const config = readTelegramConfig(env);
  if (!config) return false;

  const notification = buildOrderNotification(order, {
    todayIso: jakartaDate(now),
    appUrl: config.appUrl,
  });

  const payload: {
    chat_id: string;
    text: string;
    disable_web_page_preview: boolean;
    reply_markup?: {
      inline_keyboard: { text: string; url: string }[][];
    };
  } = {
    chat_id: config.chatId,
    text: notification.text,
    disable_web_page_preview: true,
  };

  if (notification.buttonUrl) {
    payload.reply_markup = {
      inline_keyboard: [
        [{ text: "Buka detail pesanan", url: notification.buttonUrl }],
      ],
    };
  }

  const send: FetchLike =
    fetchImpl ?? ((url, init) => fetch(url, init));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(1, timeoutMs));

  try {
    const response = await send(
      `${config.apiBase}/bot${config.token}/sendMessage`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      },
    );

    if (!response.ok) {
      const detail = await telegramErrorDetail(response);
      logger.error(
        `[notify] Telegram menolak notifikasi (HTTP ${response.status})${
          detail ? `: ${detail}` : ""
        }`,
      );
      return false;
    }

    return true;
  } catch (error) {
    logger.error(
      `[notify] gagal mengirim notifikasi Telegram: ${errorMessage(
        error,
        timeoutMs,
        config.token,
      )}`,
    );
    return false;
  } finally {
    clearTimeout(timer);
  }
}
