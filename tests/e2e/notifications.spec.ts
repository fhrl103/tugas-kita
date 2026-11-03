import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { adminOrderPath, createOrder, login } from "./helpers";
import {
  E2E_APP_URL,
  E2E_TELEGRAM_CHAT_ID,
  TELEGRAM_STUB_FILE,
  TELEGRAM_STUB_URL,
  rushDeadline,
  uniqueTitle,
} from "./test-config";

test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.25" } });
test.describe.configure({ mode: "serial" });

interface TelegramBody {
  chat_id?: string;
  text?: string;
  parse_mode?: string;
  reply_markup?: {
    inline_keyboard?: { text: string; url: string }[][];
  };
}

interface StubEntry {
  at: string;
  body: TelegramBody | null;
}

async function readNotifications(): Promise<StubEntry[]> {
  let raw = "";
  try {
    raw = await readFile(TELEGRAM_STUB_FILE, "utf8");
  } catch {
    return [];
  }

  return raw
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .flatMap((line) => {
      try {
        const parsed = JSON.parse(line) as StubEntry;
        return parsed.body ? [parsed] : [];
      } catch {
        // Baris bisa sedang ditulis saat dibaca; abaikan dan coba lagi.
        return [];
      }
    });
}

async function waitForNotification(shortId: string): Promise<TelegramBody> {
  const deadline = Date.now() + 20_000;

  while (Date.now() < deadline) {
    for (const entry of await readNotifications()) {
      if (entry.body?.text?.includes(`#${shortId}`)) return entry.body;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }

  throw new Error(
    `Notifikasi Telegram untuk #${shortId} tidak diterima (file: ${TELEGRAM_STUB_FILE})`,
  );
}

test("pesanan baru mengirim notifikasi Telegram tanpa data pribadi client", async ({
  page,
}) => {
  const title = uniqueTitle("Notif Telegram");
  const { path } = await createOrder(page, title, {
    packageId: "standar",
    pages: "12",
    deadline: rushDeadline(1),
  });

  const id = path.split("/").pop() ?? "";
  const shortId = id.slice(0, 8).toUpperCase();
  expect(shortId).toHaveLength(8);

  const body = await waitForNotification(shortId);

  expect(body.chat_id).toBe(E2E_TELEGRAM_CHAT_ID);
  expect(body.parse_mode).toBeUndefined();

  const text = body.text ?? "";
  expect(text).toContain(`Pesanan baru #${shortId}`);
  expect(text).toContain(title);
  expect(text).toContain("Paket: Makalah Standar");
  expect(text).toContain("Jatuh tempo besok");
  expect(text).toContain("Halaman: 12 halaman");
  // Standar 30.000 + biaya kilat 15.000 (tenggat besok).
  expect(text).toMatch(/Rp[\s\u00a0]*45\.000/);
  expect(text).toContain("Kilat: ya");

  // Notifikasi tidak boleh membocorkan identitas atau kontak client.
  expect(text).not.toContain("Client E2E");
  expect(text).not.toContain("081234567890");
  const serialized = JSON.stringify(body);
  expect(serialized).not.toContain("Client E2E");
  expect(serialized).not.toContain("081234567890");

  // Tombol mengarah ke halaman detail admin, bukan halaman publik client.
  const button = body.reply_markup?.inline_keyboard?.[0]?.[0];
  expect(button?.text).toBe("Buka detail pesanan");
  expect(button?.url).toBe(`${E2E_APP_URL}/admin/orders/${id}`);

  // Pastikan tautan itu benar-benar bisa dibuka setelah login admin.
  await login(page);
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto(adminOrderPath(path));
  await expect(
    page.getByRole("heading", { name: `Pesanan #${shortId}` }),
  ).toBeVisible();
  await expect(page.getByText(title)).toBeVisible();
});

test("dua pesanan berurutan sama-sama mendapat notifikasi", async ({
  page,
  request,
}) => {
  // Antrean `after()` tidak boleh saling menimpa: setiap pesanan punya
  // notifikasinya sendiri, walau dibuat beruntun.
  const first = await createOrder(page, uniqueTitle("Notif Pertama"), {
    packageId: "hemat",
    deadline: rushDeadline(3),
  });
  const second = await createOrder(page, uniqueTitle("Notif Kedua"), {
    packageId: "hemat",
    deadline: rushDeadline(3),
  });

  for (const order of [first, second]) {
    const shortId = (order.path.split("/").pop() ?? "")
      .slice(0, 8)
      .toUpperCase();
    const body = await waitForNotification(shortId);
    expect(body.text).toContain(order.title);
  }

  // Stub tetap sehat setelah menerima beberapa pesan.
  const health = await request.get(`${TELEGRAM_STUB_URL}/health`);
  expect(health.ok()).toBe(true);
});
