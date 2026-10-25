import { expect, test } from "@playwright/test";

test("pesan tanpa bayar di awal tampil di hero dan dekat katalog", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page.getByTestId("payment-note-hero")).toContainText(
    "Tanpa bayar di awal",
  );
  await expect(page.getByTestId("payment-note-hero")).toContainText(
    "draf setengah jadi",
  );
  await expect(page.getByTestId("payment-note-packages")).toContainText(
    "Tanpa bayar di awal",
  );
  await expect(page.getByTestId("payment-note-packages")).toContainText(
    "draf setengah jadi",
  );
});

test("contoh hasil berwatermark dan tidak menyediakan dokumen utuh", async ({
  page,
}) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "Contoh Hasil" }),
  ).toBeVisible();
  await expect(page.getByAltText(/watermark CONTOH/)).toHaveCount(2);
  await expect(
    page
      .getByText("Contoh format dan kualitas, bukan hasil pesanan tertentu.")
      .first(),
  ).toBeVisible();
  await expect(page.getByText("CONTOH", { exact: true }).first()).toBeVisible();

  await expect(
    page.locator('a[href$=".pdf"], a[href$=".docx"], a[href$=".pptx"]'),
  ).toHaveCount(0);
});

test("gambar contoh dapat diperbesar lalu ditutup", async ({ page }) => {
  await page.goto("/");

  await page
    .getByRole("button", { name: /Perbesar Makalah: Literasi Digital/ })
    .click();

  const dialog = page.locator("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("img")).toBeVisible();
  await expect(
    dialog.getByText("Makalah · CONTOH", { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByText(/dokumen lengkap tidak disediakan/i),
  ).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
});

test("testimoni tidak dirender saat belum ada data", async ({ page }) => {
  await page.goto("/");

  await expect(page.locator("#testimoni")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Testimoni" }),
  ).toHaveCount(0);
});

test("counter tugas selesai tidak muncul di bawah sepuluh", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page.getByText(/^\d+ tugas selesai$/)).toHaveCount(0);
});

test("landing tidak overflow horizontal di mobile dan desktop", async ({
  page,
}) => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/");

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );

    expect(overflow).toBeLessThanOrEqual(1);
  }
});
