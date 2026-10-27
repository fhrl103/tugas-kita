import { expect, test } from "@playwright/test";
import { createOrder } from "./helpers";

test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.21" } });

test("CTA pesan sekarang membuka formulir pesanan", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Pesan sekarang" }).first().click();

  await expect(page).toHaveURL(/\/pesan$/);
  await expect(
    page.getByRole("heading", { name: "Pesan layanan" }),
  ).toBeVisible();
});

test("kartu paket membuka formulir dengan paket terpilih", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Pilih paket Makalah Plus" }).click();

  await expect(page).toHaveURL(/\/pesan\?paket=plus$/);
  await expect(page.locator("#package_id")).toHaveValue("plus");
});

test("client dapat membuat pesanan lalu melihat statusnya", async ({ page }) => {
  const { title, path } = await createOrder(page);

  await expect(page.getByText("Pesanan berhasil dibuat")).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Pesanan #/ })).toBeVisible();
  await expect(page.getByText(title)).toBeVisible();
  await expect(page.getByText("Baru", { exact: true }).first()).toBeVisible();
  // Paket standar (Rp30.000) dengan 12 halaman: belum kena biaya halaman.
  await expect(page.getByText("Rp 30.000").first()).toBeVisible();
  await expect(page.getByText(/0\s*\/\s*1\s*terpakai/)).toBeVisible();

  const whatsapp = page.getByRole("link", { name: "Hubungi via WhatsApp" });
  await expect(whatsapp).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/6281234567890/,
  );

  await page.reload();
  await expect(page.getByText(title)).toBeVisible();
  await expect(page.getByText("Baru", { exact: true }).first()).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(path);
});
