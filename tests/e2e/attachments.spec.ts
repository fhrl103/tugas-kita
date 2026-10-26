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

async function fillOrderForm(page: Page, title: string): Promise<void> {
  await page.goto("/pesan");
  await page.fill("#title", title);
  await page.fill("#deadline", futureDate());
  await page.fill("#client_contact", "081234567890");
  await page.fill("#client_name", "Client Lampiran");
  await page.fill("#length", "12 halaman");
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
