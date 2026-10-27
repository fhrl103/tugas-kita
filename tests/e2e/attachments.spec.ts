import { expect, test, type Page } from "@playwright/test";
import { adminOrderPath, login } from "./helpers";
import { futureDate, uniqueTitle } from "./test-config";

test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.23" } });
test.describe.configure({ mode: "serial" });

const PDF = Buffer.from(
  [
    "%PDF-1.7",
    "1 0 obj",
    "<< /Type /Catalog /Pages 2 0 R >>",
    "endobj",
    "2 0 obj",
    "<< /Type /Pages /Kids [] /Count 0 >>",
    "endobj",
    "trailer",
    "<< /Root 1 0 R >>",
    "%%EOF",
  ].join("\n"),
);

/**
 * Menunggu form pesanan benar-benar ter-hydrate. Kalau test berinteraksi
 * sebelum itu, React menimpa nilai input dan lampiran tidak pernah masuk ke
 * state (gejalanya "0/5 file" walau file sudah dipilih).
 * Rincian harga dihitung di client, jadi kemunculannya jadi penanda aman.
 */
async function waitForOrderFormReady(page: Page): Promise<void> {
  const pricing = page.getByRole("region", { name: "Rincian harga" });
  await expect(async () => {
    await page.fill("#pages", "12");
    await page.fill("#deadline", futureDate());
    await expect(pricing).toContainText("Harga paket", { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
}

async function fillOrderForm(page: Page, title: string): Promise<void> {
  await page.goto("/pesan");
  await waitForOrderFormReady(page);
  await page.fill("#title", title);
  await page.fill("#deadline", futureDate());
  await page.fill("#client_contact", "081234567890");
  await page.fill("#client_name", "Client Lampiran");
  await page.fill("#pages", "12");
}

async function submitOrder(page: Page): Promise<string> {
  await page.getByRole("button", { name: "Kirim pesanan" }).click();
  await expect(page).toHaveURL(/\/pesan\/[0-9a-f-]+\?baru=1$/);
  return new URL(page.url()).pathname;
}

test("pesanan dengan lampiran: admin bisa mengunduh, pengunjung tidak", async ({
  page,
  request,
}) => {
  const title = uniqueTitle("E2E Lampiran");
  await fillOrderForm(page, title);
  await page.locator('[data-testid="attachment-input"]').setInputFiles({
    name: "rubrik.pdf",
    mimeType: "application/pdf",
    buffer: PDF,
  });

  await expect(page.getByText("rubrik.pdf")).toBeVisible();
  await expect(page.getByText(/PDF ·/)).toBeVisible();

  const path = await submitOrder(page);
  await expect(page.getByText("Pesanan berhasil dibuat")).toBeVisible();

  await login(page);
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto(adminOrderPath(path));

  const attachmentSection = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Lampiran" }) });
  await expect(attachmentSection).toContainText("rubrik.pdf");
  await expect(attachmentSection).toContainText("PDF");

  const downloadLink = page.getByRole("link", { name: "Unduh rubrik.pdf" });
  const href = await downloadLink.getAttribute("href");
  expect(href).toMatch(
    /^\/admin\/orders\/[0-9a-f-]+\/attachments\/[0-9a-f-]+$/,
  );

  const anonymous = await request.get(href as string);
  expect(anonymous.status()).toBe(404);

  const firstDownload = await page.request.get(href as string);
  expect(firstDownload.status()).toBe(200);
  expect(firstDownload.headers()["content-type"]).toContain("application/pdf");
  expect(firstDownload.headers()["content-disposition"]).toContain(
    "attachment",
  );
  expect(firstDownload.headers()["cache-control"]).toContain("no-store");
  expect(Buffer.from(await firstDownload.body())).toEqual(PDF);

  // URL lampiran yang ditebak tidak membocorkan file.
  const guessed = await page.request.get(
    `/admin/orders/${path.split("/").pop()}/attachments/00000000-0000-4000-8000-000000000000`,
  );
  expect(guessed.status()).toBe(404);
});

test("file yang ditolak server tidak menghalangi pesanan tanpa lampiran", async ({
  page,
}) => {
  const title = uniqueTitle("E2E Tolak");
  await fillOrderForm(page, title);
  await page.locator('[data-testid="attachment-input"]').setInputFiles({
    name: "palsu.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("<html>bukan pdf</html>"),
  });

  await expect(page.getByText("palsu.pdf")).toBeVisible();
  await page.getByRole("button", { name: "Kirim pesanan" }).click();

  const attachmentField = page.getByRole("region", {
    name: "Lampiran pendukung (opsional)",
  });
  await expect(attachmentField.getByRole("alert")).toContainText(
    "isi file bukan PDF",
  );
  await expect(
    page.getByRole("button", { name: "Hapus lampiran palsu.pdf" }),
  ).toHaveCount(0);

  const path = await submitOrder(page);
  await login(page);
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto(adminOrderPath(path));

  await expect(
    page.getByText("Belum ada lampiran dari client."),
  ).toBeVisible();
});

// Nama file panjang tidak boleh melebarkan form atau halaman. Regresi ini
// muncul karena kolom grid memakai min-content sebagai minimum, sehingga
// daftar lampiran yang panjang mendorong seluruh pembungkus ke kanan.
test("nama file panjang tetap muat tanpa melebarkan form", async ({ page }) => {
  const longName =
    "rubrik-penilaian-dosen-semester-ganjil-2026-revisi-final-jangan-lupa-revisi-terakhir-sekali.pdf";

  for (const viewport of [
    { width: 1280, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/pesan");
    await waitForOrderFormReady(page);
    await page.locator('[data-testid="attachment-input"]').setInputFiles({
      name: longName,
      mimeType: "application/pdf",
      buffer: PDF,
    });

    const field = page.getByRole("region", {
      name: "Lampiran pendukung (opsional)",
    });
    await expect(field.getByText(longName)).toBeVisible();

    const metrics = await page.evaluate(() => {
      const section = document.querySelector<HTMLElement>(
        "[aria-labelledby=attachments-heading]",
      );
      const row = section?.querySelector<HTMLElement>("ul li");
      return {
        viewport: document.documentElement.clientWidth,
        pageScrollWidth: document.documentElement.scrollWidth,
        sectionWidth: section?.getBoundingClientRect().width ?? 0,
        rowWidth: row?.getBoundingClientRect().width ?? 0,
        rowScrollWidth: row?.scrollWidth ?? 0,
        nameClipped: (() => {
          const name = section?.querySelector<HTMLElement>("ul li p");
          if (!name) return false;
          return name.scrollWidth > name.clientWidth;
        })(),
      };
    });

    // Halaman tidak boleh punya scroll horizontal.
    expect(metrics.pageScrollWidth).toBeLessThanOrEqual(metrics.viewport);
    // Baris file menyesuaikan lebar pembungkus, bukan sebaliknya.
    expect(metrics.rowWidth).toBeLessThanOrEqual(metrics.sectionWidth);
    expect(metrics.rowScrollWidth).toBeLessThanOrEqual(metrics.rowWidth);
    // Nama file dipotong dengan elipsis, bukan mendorong keluar.
    expect(metrics.nameClipped).toBe(true);
  }
});
