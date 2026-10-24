import { expect, type Page } from "@playwright/test";
import { E2E_PASSWORD, futureDate, uniqueTitle } from "./test-config";

export async function createOrder(
  page: Page,
  title = uniqueTitle(),
): Promise<{ title: string; path: string }> {
  await page.goto("/pesan");
  await page.fill("#title", title);
  await page.fill("#deadline", futureDate());
  await page.fill("#client_contact", "081234567890");
  await page.fill("#client_name", "Client E2E");
  await page.fill("#length", "12 halaman");
  await page.getByRole("button", { name: "Kirim pesanan" }).click();

  await expect(page).toHaveURL(/\/pesan\/[0-9a-f-]+\?baru=1$/);

  return {
    title,
    path: new URL(page.url()).pathname,
  };
}

export async function login(
  page: Page,
  password = E2E_PASSWORD,
  totpCode?: string,
): Promise<void> {
  await page.goto("/admin/login");
  await page.fill("#password", password);
  if (totpCode !== undefined) {
    await page.fill("#totp", totpCode);
  }
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
}

export function adminOrderPath(publicPath: string): string {
  return publicPath.replace("/pesan/", "/admin/orders/");
}
