import { expect, test, type Page } from "@playwright/test";
import { createOrder } from "./helpers";

test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.26" } });

const PRIVATE_INSTRUCTION = "Instruksi privat pemilik pesanan";
const CLIENT_PHONE = "081234567890";

async function trackingCodeOnPage(page: Page): Promise<string> {
  const code = await page
    .locator("span.font-mono")
    .filter({ hasText: /^TK-[A-Z2-9]{6}$/ })
    .first()
    .textContent();
  if (!code) throw new Error("Kode pelacakan tidak ditemukan di halaman sukses");
  return code.trim();
}

async function createOrderWithInstructions(page: Page) {
  await page.goto("/pesan");
  const title = `Akses ${Date.now()} ${Math.random().toString(36).slice(2, 6)}`;
  await page.fill("#title", title);
  await page.fill("#deadline", "2027-03-01");
  await page.fill("#pages", "12");
  await page.fill("#client_contact", CLIENT_PHONE);
  await page.fill("#client_name", "Client Akses");
  await page.fill("#instructions", PRIVATE_INSTRUCTION);
  await page.getByRole("button", { name: "Kirim pesanan" }).click();
  await expect(page).toHaveURL(/\/pesan\/[0-9a-f-]+\?baru=1$/);

  return {
    title,
    path: new URL(page.url()).pathname,
    code: await trackingCodeOnPage(page),
  };
}

test("halaman pesanan tidak membuka data sebelum verifikasi", async ({
  page,
  context,
}) => {
  const { title, path, code } = await createOrderWithInstructions(page);

  // Hanya URL pesanan: tanpa cookie akses tidak ada data yang dikirim.
  await context.clearCookies();
  await page.goto(path);

  await expect(
    page.getByRole("heading", { name: "Verifikasi akses pesanan" }),
  ).toBeVisible();
  await expect(
    page.locator('meta[name="robots"]'),
  ).toHaveAttribute("content", /noindex/);

  const hiddenBody = await page.locator("body").innerText();
  expect(hiddenBody).not.toContain(title);
  expect(hiddenBody).not.toContain(PRIVATE_INSTRUCTION);
  expect(hiddenBody).not.toContain(CLIENT_PHONE);

  // 4 digit yang salah ditolak dengan pesan generik.
  await page.fill("#code", code);
  await page.fill("#phone_last4", "0000");
  await page.getByRole("button", { name: "Buka pesanan" }).click();
  await expect(
    page.getByText("Kode pesanan atau 4 digit WhatsApp tidak cocok. Periksa kembali."),
  ).toBeVisible();

  // Kode + 4 digit yang benar membuka detail pesanan.
  await page.fill("#code", code.toLowerCase());
  await page.fill("#phone_last4", "7890");
  await page.getByRole("button", { name: "Buka pesanan" }).click();

  await expect(page.getByRole("heading", { name: /^Pesanan #/ })).toBeVisible();
  await expect(page.getByText(title)).toBeVisible();
  await expect(page.getByText(PRIVATE_INSTRUCTION)).toBeVisible();
});

test("akses satu pesanan tidak membuka pesanan lain", async ({
  page,
  context,
}) => {
  const first = await createOrderWithInstructions(page);
  const second = await createOrder(page);

  await context.clearCookies();

  await page.goto(first.path);
  await page.fill("#code", first.code);
  await page.fill("#phone_last4", "7890");
  await page.getByRole("button", { name: "Buka pesanan" }).click();
  await expect(page.getByText(first.title)).toBeVisible();

  await page.goto(second.path);
  await expect(
    page.getByRole("heading", { name: "Verifikasi akses pesanan" }),
  ).toBeVisible();

  const hiddenBody = await page.locator("body").innerText();
  expect(hiddenBody).not.toContain(second.title);
});
