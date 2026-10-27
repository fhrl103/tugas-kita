import { expect, type Page } from "@playwright/test";
import {
  E2E_PASSWORD,
  futureDate,
  JAKARTA_TZ,
  rushDeadline,
  uniqueTitle,
} from "./test-config";

export interface CreateOrderOptions {
  packageId?: "hemat" | "standar" | "plus" | "ppt";
  pages?: string;
  deadline?: string;
  clientName?: string;
}

/**
 * Menunggu form pesanan benar-benar ter-hydrate. Kalau test berinteraksi
 * sebelum itu, React menimpa nilai input dan lampiran tidak pernah masuk ke
 * state (gejalanya "0/5 file" walau file sudah dipilih).
 * Rincian harga dihitung di client, jadi kemunculannya jadi penanda aman.
 */
export async function waitForOrderFormReady(page: Page): Promise<void> {
  const pricing = page.getByRole("region", { name: "Rincian harga" });
  await expect(async () => {
    await page.fill("#pages", "12");
    await page.fill("#deadline", futureDate());
    await expect(pricing).toContainText("Harga paket", { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
}

export async function createOrder(
  page: Page,
  title = uniqueTitle(),
  options: CreateOrderOptions = {},
): Promise<{ title: string; path: string }> {
  await page.goto("/pesan");
  await waitForOrderFormReady(page);
  if (options.packageId) {
    await page.selectOption("#package_id", options.packageId);
  }
  await page.fill("#title", title);
  await page.fill("#deadline", options.deadline ?? futureDate());
  await page.fill("#pages", options.pages ?? "12");
  await page.fill("#client_contact", "081234567890");
  await page.fill("#client_name", options.clientName ?? "Client E2E");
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

/**
 * Tenggat "besok" menurut kalender Jakarta, dipakai untuk memicu biaya kilat.
 * Diniatkan di sini supaya tes tidak bergantung jam berapa ia dijalankan.
 */
export function tomorrowInJakarta(): string {
  return rushDeadline(1, JAKARTA_TZ);
}
