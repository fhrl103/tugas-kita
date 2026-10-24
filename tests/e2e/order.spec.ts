import { expect, test } from "@playwright/test";
import { createOrder } from "./helpers";

test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.21" } });

test("client dapat membuat pesanan lalu melihat statusnya", async ({ page }) => {
  const { title, path } = await createOrder(page);

  await expect(page.getByText("Pesanan berhasil dibuat")).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Pesanan #/ })).toBeVisible();
  await expect(page.getByText(title)).toBeVisible();
  await expect(page.getByText("Baru", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Rp 50.000").first()).toBeVisible();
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
