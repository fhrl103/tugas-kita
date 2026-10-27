import { expect, test, type Page } from "@playwright/test";
import {
  adminOrderPath,
  login,
  tomorrowInJakarta,
} from "./helpers";
import { futureDate, uniqueTitle } from "./test-config";

test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.42" } });
test.describe.configure({ mode: "serial" });

const NORMAL_DEADLINE = futureDate(14);

function pricingSection(page: Page) {
  return page.getByRole("region", { name: "Rincian harga" });
}

async function fillOrder(
  page: Page,
  options: { packageId: string; pages: string; deadline: string },
): Promise<void> {
  await page.goto("/pesan");
  await page.selectOption("#package_id", options.packageId);
  await page.fill("#title", uniqueTitle("E2E Harga"));
  await page.fill("#deadline", options.deadline);
  await page.fill("#pages", options.pages);
  await page.fill("#client_contact", "081234567890");
}

test("total di form sama dengan total yang tersimpan", async ({ page }) => {
  await fillOrder(page, {
    packageId: "hemat",
    pages: "28",
    deadline: tomorrowInJakarta(),
  });

  // 20.000 (paket) + 5.000 (28 halaman) + 10.000 (kilat) = 35.000
  const section = pricingSection(page);
  await expect(section).toContainText("Harga paket");
  await expect(section).toContainText("Biaya halaman (28 halaman)");
  await expect(section).toContainText("Biaya kilat");
  await expect(section).toContainText("Rp 35.000");
  await expect(
    page.getByText(/Biaya kilat muncul karena tenggatmu/),
  ).toBeVisible();

  await page.getByRole("button", { name: "Kirim pesanan" }).click();
  await expect(page).toHaveURL(/\/pesan\/[0-9a-f-]+\?baru=1$/);

  // Halaman status client: angka yang sama dengan yang dilihat saat memesan.
  const clientSummary = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Ringkasan" }) });
  await expect(clientSummary).toContainText("Rp 35.000");
  await expect(clientSummary).toContainText("Biaya halaman (28 halaman)");
  await expect(clientSummary).toContainText("Biaya kilat");
  await expect(clientSummary).toContainText("Jumlah halaman: 28");

  const publicPath = new URL(page.url()).pathname;

  await login(page);
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto(adminOrderPath(publicPath));

  // Admin: penanda kilat + rincian yang sama.
  await expect(page.getByText("Kilat", { exact: true }).first()).toBeVisible();
  const adminBreakdown = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Rincian harga" }) });
  await expect(adminBreakdown).toContainText("Rp 35.000");
  await expect(adminBreakdown).toContainText("Biaya halaman (28 halaman)");
  await expect(adminBreakdown).toContainText("Biaya kilat");
  await expect(adminBreakdown).toContainText("Rp 20.000");
  await expect(adminBreakdown).toContainText("Rp 5.000");
  await expect(adminBreakdown).toContainText("Rp 10.000");
});

test("pesanan normal tanpa biaya tambahan tetap konsisten", async ({
  page,
}) => {
  await fillOrder(page, {
    packageId: "standar",
    pages: "24",
    deadline: NORMAL_DEADLINE,
  });

  const section = pricingSection(page);
  await expect(section).toContainText("Rp 30.000");
  await expect(section).not.toContainText("Biaya halaman");
  await expect(section).not.toContainText("Biaya kilat");
  await expect(section).toContainText("Tanpa biaya tambahan.");

  await page.getByRole("button", { name: "Kirim pesanan" }).click();
  await expect(page).toHaveURL(/\/pesan\/[0-9a-f-]+\?baru=1$/);

  const clientSummary = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Ringkasan" }) });
  await expect(clientSummary).toContainText("Rp 30.000");
  await expect(clientSummary).toContainText("Jumlah halaman: 24");
});

test("paket Plus dengan tenggat kilat ditolak dengan saran yang jelas", async ({
  page,
}) => {
  await fillOrder(page, {
    packageId: "plus",
    pages: "12",
    deadline: tomorrowInJakarta(),
  });

  const section = pricingSection(page);
  await expect(section).toContainText("tidak menyediakan opsi kilat");
  await expect(section).toContainText("tenggat minimal 2 hari");
  await expect(section).toContainText("Hemat/Standar");

  // Tombol kirim terkunci sampai client mengubah tenggat atau paketnya.
  await expect(page.getByRole("button", { name: "Kirim pesanan" })).toBeDisabled();

  await page.fill("#deadline", NORMAL_DEADLINE);
  await expect(section).toContainText("Rp 60.000");
  await expect(page.getByRole("button", { name: "Kirim pesanan" })).toBeEnabled();
});

test("jumlah halaman di atas batas mengarahkan client menghubungi admin", async ({
  page,
}) => {
  await fillOrder(page, {
    packageId: "hemat",
    pages: "101",
    deadline: NORMAL_DEADLINE,
  });

  const section = pricingSection(page);
  await expect(section).toContainText("Jumlah halaman maksimal 100");
  await expect(section).toContainText("hubungi kami lewat WhatsApp");
  await expect(page.getByRole("button", { name: "Kirim pesanan" })).toBeDisabled();
});

test("PPT tidak kena biaya halaman", async ({ page }) => {
  await page.goto("/pesan");
  await page.selectOption("#package_id", "ppt");

  await expect(page.getByLabel(/Jumlah slide/)).toBeVisible();
  await expect(page.getByText(/Jumlah slide tidak memengaruhi harga/)).toBeVisible();

  await page.fill("#pages", "60");
  await page.fill("#title", uniqueTitle("E2E PPT"));
  await page.fill("#deadline", NORMAL_DEADLINE);

  const section = pricingSection(page);
  await expect(section).toContainText("Rp 15.000");
  await expect(section).not.toContainText("Biaya halaman");
});

test("harga coret promo hanya tampilan: form menagih harga perkenalan", async ({
  page,
}) => {
  await page.goto("/");
  const hematCard = page
    .locator("div")
    .filter({ has: page.getByRole("heading", { name: "Makalah Hemat" }) })
    .last();
  await expect(hematCard).toContainText("Rp 20.000");
  await expect(hematCard.locator("span.line-through")).toContainText("Rp 30.000");
  await expect(hematCard).toContainText("Harga perkenalan");

  await page.goto("/pesan?paket=hemat");
  await expect(page.locator("#package_id")).toHaveValue("hemat");
  const aside = page
    .locator("aside")
    .filter({ has: page.getByText("Ringkasan paket") });
  await expect(aside).toContainText("Rp 20.000");
  await expect(aside.locator("span.line-through")).toContainText("Rp 30.000");

  await page.fill("#pages", "10");
  await page.fill("#title", uniqueTitle("E2E Promo"));
  await page.fill("#deadline", NORMAL_DEADLINE);
  await expect(pricingSection(page)).toContainText("Rp 20.000");
});
