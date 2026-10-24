import { expect, test } from "@playwright/test";
import { createOrder } from "./helpers";

test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.31" } });

const PRIVATE_INSTRUCTION = "Instruksi privat untuk tracker";
const CLIENT_PHONE = "081234567890";

async function createTrackableOrder(page: import("@playwright/test").Page) {
  await page.goto("/pesan");
  const title = `Tracker ${Date.now()} ${Math.random().toString(36).slice(2, 6)}`;
  await page.fill("#title", title);
  await page.fill("#deadline", "2027-03-01");
  await page.fill("#client_contact", CLIENT_PHONE);
  await page.fill("#client_name", "Client Tracker");
  await page.fill("#length", "8 halaman");
  await page.fill("#instructions", PRIVATE_INSTRUCTION);
  await page.getByRole("button", { name: "Kirim pesanan" }).click();
  await expect(page).toHaveURL(/\/pesan\/[0-9a-f-]+\?baru=1$/);

  const codeText = await page
    .locator("span.font-mono")
    .filter({ hasText: /^TK-[A-Z2-9]{6}$/ })
    .first()
    .textContent();
  if (!codeText) {
    throw new Error("Kode pelacakan tidak ditemukan di halaman sukses");
  }
  return { title, code: codeText.trim() };
}

test("pesanan baru menampilkan kode pelacakan", async ({ page }) => {
  const { code } = await createTrackableOrder(page);
  expect(code).toMatch(/^TK-[A-Z2-9]{6}$/);
});

test("kode dan 4 digit WA yang benar menampilkan status", async ({ page }) => {
  const { title, code } = await createTrackableOrder(page);

  await page.goto("/lacak");
  await page.fill("#code", code.toLowerCase());
  await page.fill("#phone_last4", "7890");
  await page.getByRole("button", { name: "Lacak pesanan" }).click();

  await expect(page.getByText(title)).toBeVisible();
  await expect(page.getByText(code, { exact: true })).toBeVisible();
  await expect(page.getByText("Baru", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Kuota revisi: 0 \/ 1 terpakai/)).toBeVisible();
});

test("hasil tracker tidak menampilkan instruksi atau nomor WA", async ({ page }) => {
  const { code } = await createTrackableOrder(page);

  await page.goto("/lacak");
  await page.fill("#code", code);
  await page.fill("#phone_last4", "7890");
  await page.getByRole("button", { name: "Lacak pesanan" }).click();
  await expect(page.getByText(code, { exact: true })).toBeVisible();

  const body = await page.locator("body").innerText();
  expect(body).not.toContain(PRIVATE_INSTRUCTION);
  expect(body).not.toContain(CLIENT_PHONE);
});

test("4 digit WA yang salah ditolak dengan pesan yang sama seperti kode salah", async ({
  page,
}) => {
  const { code } = await createTrackableOrder(page);
  const generic = "Kode atau 4 digit WhatsApp tidak cocok. Periksa kembali.";

  await page.goto("/lacak");
  await page.fill("#code", code);
  await page.fill("#phone_last4", "0000");
  await page.getByRole("button", { name: "Lacak pesanan" }).click();
  await expect(page.getByText(generic)).toBeVisible();

  await page.fill("#code", "TK-BBBBBB");
  await page.fill("#phone_last4", "7890");
  await page.getByRole("button", { name: "Lacak pesanan" }).click();
  await expect(page.getByText(generic)).toBeVisible();
});
