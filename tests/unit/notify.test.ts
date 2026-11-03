import { describe, expect, it, vi } from "vitest";
import {
  NOTIFICATION_TITLE_MAX,
  TELEGRAM_API_BASE,
  TELEGRAM_TIMEOUT_MS,
  buildOrderNotification,
  readTelegramConfig,
  sendOrderNotification,
  type FetchLike,
} from "@/lib/notify";
import { formatRupiah, getPackage } from "@/lib/packages";
import type { Order } from "@/lib/types";

const TODAY = "2026-10-27";

const ORDER: Order = {
  id: "12345678-aaaa-bbbb-cccc-dddddddddddd",
  tracking_code: "TK-ABC123",
  created_at: "2026-10-27T03:00:00.000Z",
  package_id: "standar",
  title: "Makalah Ekonomi",
  deadline: "2026-10-28",
  // Data ini tidak boleh ikut terkirim ke Telegram.
  client_name: "Client Rahasia",
  client_contact: "081298765432",
  instructions: "Instruksi yang bersifat privat",
  sources: "Sumber privat",
  length: "",
  notes: "",
  price: 45000,
  pricing: {
    base_price: 30000,
    page_surcharge: 0,
    rush_surcharge: 15000,
    pages: 12,
    rush: true,
    total: 45000,
  },
  status: "baru",
  revisions_quota: 1,
  revisions_used: 0,
  payment_confirmed_at: null,
  half_sent_at: null,
  history: [{ status: "baru", at: "2026-10-27T03:00:00.000Z" }],
  attachments: [],
};

const ENV = {
  TELEGRAM_BOT_TOKEN: "123456:test-token",
  TELEGRAM_CHAT_ID: "-1009876543210",
  TELEGRAM_API_BASE: "http://127.0.0.1:3199/",
  APP_URL: "https://tugaskita.example.com/",
};

describe("readTelegramConfig", () => {
  it("nonaktif kalau token atau chat ID belum diisi", () => {
    expect(readTelegramConfig({})).toBeNull();
    expect(readTelegramConfig({ TELEGRAM_BOT_TOKEN: "abc" })).toBeNull();
    expect(readTelegramConfig({ TELEGRAM_CHAT_ID: "123" })).toBeNull();
    expect(
      readTelegramConfig({ TELEGRAM_BOT_TOKEN: "  ", TELEGRAM_CHAT_ID: "  " }),
    ).toBeNull();
  });

  it("memakai API default dan membersihkan garis miring di akhir", () => {
    const config = readTelegramConfig({
      TELEGRAM_BOT_TOKEN: "  123456:test-token ",
      TELEGRAM_CHAT_ID: " -1009876543210 ",
      APP_URL: "https://tugaskita.example.com/",
    });

    expect(config).toEqual({
      token: "123456:test-token",
      chatId: "-1009876543210",
      apiBase: TELEGRAM_API_BASE,
      appUrl: "https://tugaskita.example.com",
    });
  });

  it("APP_URL kosong membuat tombol detail tidak dipakai", () => {
    expect(
      readTelegramConfig({
        TELEGRAM_BOT_TOKEN: "token",
        TELEGRAM_CHAT_ID: "chat",
        APP_URL: "  ",
      })?.appUrl,
    ).toBeNull();
  });
});

describe("buildOrderNotification", () => {
  it("memuat ringkasan pesanan yang dibutuhkan admin", () => {
    const { text } = buildOrderNotification(ORDER, {
      todayIso: TODAY,
      appUrl: "https://tugaskita.example.com",
    });

    expect(text).toContain("#12345678");
    expect(text).toContain(
      `Paket: ${getPackage("standar")?.name ?? "Makalah Standar"}`,
    );
    expect(text).toContain("Judul: Makalah Ekonomi");
    expect(text).toContain("Tenggat: 28 Okt 2026 · Jatuh tempo besok");
    expect(text).toContain("Halaman: 12 halaman");
    expect(text).toContain(`Total: ${formatRupiah(45000)}`);
    expect(text).toContain(`Kilat: ya (+${formatRupiah(15000)})`);
  });

  it("tidak pernah memuat nama, kontak, atau instruksi client", () => {
    const { text } = buildOrderNotification(ORDER, { todayIso: TODAY });

    expect(text).not.toContain("Client Rahasia");
    expect(text).not.toContain("081298765432");
    expect(text).not.toContain("Instruksi yang bersifat privat");
    expect(text).not.toContain("Sumber privat");
  });

  it("memakai label tenggat yang sama dengan dashboard", () => {
    const cases: { deadline: string; label: string }[] = [
      { deadline: "2026-10-26", label: "Terlambat 1 hari" },
      { deadline: "2026-10-27", label: "Jatuh tempo hari ini" },
      { deadline: "2026-10-28", label: "Jatuh tempo besok" },
      { deadline: "2026-10-29", label: "Sisa 2 hari" },
    ];

    for (const { deadline, label } of cases) {
      const { text } = buildOrderNotification(
        { ...ORDER, deadline },
        { todayIso: TODAY },
      );
      expect(text).toContain(label);
    }

    // Lebih dari dua hari: tetap tampil tanggalnya, tanpa penanda.
    const { text } = buildOrderNotification(
      { ...ORDER, deadline: "2026-11-10" },
      { todayIso: TODAY },
    );
    expect(text).toContain("Tenggat: 10 Nov 2026");
    expect(text).not.toContain("Jatuh tempo");
    expect(text).not.toContain("Sisa 2 hari");
  });

  it("memotong judul yang terlalu panjang", () => {
    const longTitle = "Judul sangat panjang ".repeat(12);
    const { text } = buildOrderNotification(
      { ...ORDER, title: longTitle },
      { todayIso: TODAY },
    );
    const line = text.split("\n").find((item) => item.startsWith("Judul: "));

    expect(line).toBeDefined();
    expect(line).toContain("…");
    expect(line?.length).toBeLessThan(NOTIFICATION_TITLE_MAX + 20);
    expect(text).not.toContain(longTitle.trim());
  });

  it("merapikan baris baru pada judul agar layout pesan tetap rapi", () => {
    const { text } = buildOrderNotification(
      { ...ORDER, title: "Baris satu\nbaris dua" },
      { todayIso: TODAY },
    );
    expect(text).toContain("Judul: Baris satu baris dua");
  });

  it("membuat URL tombol detail dari APP_URL", () => {
    expect(
      buildOrderNotification(ORDER, {
        todayIso: TODAY,
        appUrl: "https://tugaskita.example.com/",
      }).buttonUrl,
    ).toBe(`https://tugaskita.example.com/admin/orders/${ORDER.id}`);

    expect(
      buildOrderNotification(ORDER, { todayIso: TODAY, appUrl: null })
        .buttonUrl,
    ).toBeNull();
  });

  it("menangani pesanan lama tanpa rincian harga secara jujur", () => {
    const legacy: Order = {
      ...ORDER,
      pricing: null,
      length: "8 halaman",
      price: 30000,
    };
    const { text } = buildOrderNotification(legacy, { todayIso: TODAY });

    expect(text).toContain("Halaman: 8 halaman");
    expect(text).toContain(`Total: ${formatRupiah(30000)}`);
    expect(text).toContain("Kilat: tidak diketahui");
  });

  it("memakai satuan slide untuk paket PPT", () => {
    const { text } = buildOrderNotification(
      {
        ...ORDER,
        package_id: "ppt",
        pricing: { ...ORDER.pricing!, pages: 10, rush: false },
      },
      { todayIso: TODAY },
    );
    expect(text).toContain("Halaman: 10 slide");
    expect(text).toContain("Kilat: tidak");
  });

  it("tetap bisa dibuat kalau tenggat tidak valid", () => {
    const { text } = buildOrderNotification(
      { ...ORDER, deadline: "bukan-tanggal" },
      { todayIso: TODAY },
    );
    expect(text).toContain("Tenggat: bukan-tanggal");
  });
});

function jsonResponse(
  body: unknown,
  status = 200,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("sendOrderNotification", () => {
  it("dilewati tanpa error kalau Telegram belum dikonfigurasi", async () => {
    const fetchImpl = vi.fn<FetchLike>();
    const logger = { error: vi.fn() };

    await expect(
      sendOrderNotification(ORDER, { env: {}, fetchImpl, logger }),
    ).resolves.toBe(false);

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("mengirim POST ke Telegram dengan pesan dan tombol detail", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchImpl: FetchLike = async (url, init) => {
      calls.push({ url, init });
      return jsonResponse({ ok: true, result: { message_id: 1 } });
    };

    await expect(
      sendOrderNotification(ORDER, {
        env: ENV,
        fetchImpl,
        now: new Date("2026-10-27T03:00:00.000Z"),
      }),
    ).resolves.toBe(true);

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(
      "http://127.0.0.1:3199/bot123456:test-token/sendMessage",
    );

    const body = JSON.parse(String(calls[0].init.body)) as {
      chat_id: string;
      text: string;
      disable_web_page_preview: boolean;
      parse_mode?: string;
      reply_markup?: {
        inline_keyboard: { text: string; url: string }[][];
      };
    };

    expect(body.chat_id).toBe("-1009876543210");
    expect(body.text).toContain("#12345678");
    expect(body.text).not.toContain("081298765432");
    expect(body.disable_web_page_preview).toBe(true);
    // Plain text: tidak ada parse_mode yang bisa membuat karakter judul rusak.
    expect(body.parse_mode).toBeUndefined();
    expect(body.reply_markup?.inline_keyboard[0][0]).toEqual({
      text: "Buka detail pesanan",
      url: `https://tugaskita.example.com/admin/orders/${ORDER.id}`,
    });
  });

  it("tidak memakai tombol kalau APP_URL kosong", async () => {
    let body: Record<string, unknown> = {};
    const fetchImpl: FetchLike = async (_url, init) => {
      body = JSON.parse(String(init.body)) as Record<string, unknown>;
      return jsonResponse({ ok: true });
    };

    await sendOrderNotification(ORDER, {
      env: { ...ENV, APP_URL: "" },
      fetchImpl,
    });

    expect(body.reply_markup).toBeUndefined();
  });

  it("mengembalikan false dan mencatat status saat Telegram menolak", async () => {
    const logger = { error: vi.fn() };
    const fetchImpl: FetchLike = async () =>
      jsonResponse({ ok: false, description: "Bad Request: chat not found" }, 400);

    await expect(
      sendOrderNotification(ORDER, { env: ENV, fetchImpl, logger }),
    ).resolves.toBe(false);

    const logged = logger.error.mock.calls.flat().join(" ");
    expect(logged).toContain("HTTP 400");
    expect(logged).toContain("chat not found");
    expect(logged).not.toContain(ENV.TELEGRAM_BOT_TOKEN);
  });

  it("menelan error jaringan dan menyensor token dari log", async () => {
    const logger = { error: vi.fn() };
    const fetchImpl: FetchLike = async () => {
      throw new Error(`gagal menghubungi ${ENV.TELEGRAM_BOT_TOKEN}`);
    };

    await expect(
      sendOrderNotification(ORDER, { env: ENV, fetchImpl, logger }),
    ).resolves.toBe(false);

    const logged = logger.error.mock.calls.flat().join(" ");
    expect(logged).toContain("[token]");
    expect(logged).not.toContain(ENV.TELEGRAM_BOT_TOKEN);
  });

  it("berhenti setelah timeout tanpa menggagalkan pemanggil", async () => {
    const logger = { error: vi.fn() };
    const fetchImpl: FetchLike = (_url, init) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => {
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
        });
      });

    await expect(
      sendOrderNotification(ORDER, {
        env: ENV,
        fetchImpl,
        logger,
        timeoutMs: 10,
      }),
    ).resolves.toBe(false);

    const logged = logger.error.mock.calls.flat().join(" ");
    expect(logged).toContain("timeout 10ms");
    expect(TELEGRAM_TIMEOUT_MS).toBeGreaterThan(0);
  });
});
