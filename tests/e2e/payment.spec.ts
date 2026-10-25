import { expect, test } from "@playwright/test";
import { adminOrderPath, createOrder, login } from "./helpers";

test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.40" } });

async function readTrackingCode(
  page: import("@playwright/test").Page,
): Promise<string> {
  const text = await page
    .locator("span.font-mono")
    .filter({ hasText: /^TK-[A-Z2-9]{6}$/ })
    .first()
    .textContent();
  if (!text) throw new Error("Kode pelacakan tidak ditemukan");
  return text.trim();
}

async function submitTracking(
  page: import("@playwright/test").Page,
  code: string,
): Promise<void> {
  await page.goto("/lacak");
  await page.fill("#code", code);
  await page.fill("#phone_last4", "7890");
  await page.getByRole("button", { name: "Lacak pesanan" }).click();
}

test("bagian pembayaran muncul hanya pada status setengah_jadi", async ({
  page,
}) => {
  const { path } = await createOrder(page);
  const code = await readTrackingCode(page);

  await login(page);
  await expect(page).toHaveURL(/\/admin$/);

  // Status diproses: bagian pembayaran tidak muncul.
  await page.goto(adminOrderPath(path));
  await page.getByRole("button", { name: "Mulai kerjakan" }).click();
  await expect(
    page.getByText("Diproses", { exact: true }).first(),
  ).toBeVisible();

  await submitTracking(page, code);
  await expect(
    page.getByRole("heading", { name: "Pembayaran" }),
  ).toHaveCount(0);

  // Status setengah_jadi: instruksi pembayaran muncul di /lacak dan /pesan/[id].
  await page.goto(adminOrderPath(path));
  await page
    .getByRole("button", { name: "Tandai draf setengah dikirim" })
    .click();
  await expect(
    page.getByText("Setengah jadi", { exact: true }).first(),
  ).toBeVisible();

  await submitTracking(page, code);
  await expect(
    page.getByRole("heading", { name: "Pembayaran" }),
  ).toBeVisible();
  await expect(page.getByText(/50\.000/).first()).toBeVisible();
  await expect(page.getByText("Salin nomor rekening")).toBeVisible();

  const proofLink = page.getByRole("link", {
    name: "Kirim bukti bayar via WA",
  });
  await expect(proofLink).toBeVisible();
  const proofHref = await proofLink.getAttribute("href");
  expect(proofHref).toMatch(/^https:\/\/wa\.me\/6281234567890\?text=/);
  const proofText = decodeURIComponent(
    new URL(proofHref ?? "").searchParams.get("text") ?? "",
  );
  expect(proofText).toContain(code);
  expect(proofText).toContain("Makalah Standar");
  expect(proofText).toContain("50.000");
  expect(proofText).toContain("Bukti transfer terlampir.");

  await page.goto(path);
  await expect(
    page.getByRole("heading", { name: "Pembayaran" }),
  ).toBeVisible();
  await expect(page.getByText("Salin nomor rekening")).toBeVisible();

  // Status dibayar: hanya keterangan singkat, tanpa tombol salin/bukti.
  await page.goto(adminOrderPath(path));
  await page.getByRole("button", { name: "Konfirmasi pembayaran" }).click();
  await expect(
    page.getByText("Dibayar", { exact: true }).first(),
  ).toBeVisible();

  await submitTracking(page, code);
  await expect(page.getByText("Pembayaran sudah kami terima.")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Kirim bukti bayar via WA" }),
  ).toHaveCount(0);
  await expect(page.getByText("Salin nomor rekening")).toHaveCount(0);
});