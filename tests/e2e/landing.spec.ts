import { expect, test } from "@playwright/test";

test("pesan tanpa bayar di awal hanya tampil di hero", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByTestId("payment-note-hero")).toContainText(
    "Tanpa bayar di awal",
  );
  await expect(page.getByTestId("payment-note-hero")).toContainText(
    "draf setengah jadi",
  );
  await expect(page.getByText("Tanpa bayar di awal.", { exact: false })).toHaveCount(
    1,
  );
});

test("contoh hasil memakai aset asli, berwatermark, dan tanpa dokumen utuh", async ({
  page,
}) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "Contoh Hasil" }),
  ).toBeVisible();
  await expect(
    page.getByText("Asas Budaya dalam Desain Pembelajaran Bahasa Arab").first(),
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

test("preview contoh terpusat, tanpa scroll, dan bisa berpindah halaman", async ({
  page,
}) => {
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 1024, height: 768 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/");

    await page
      .getByRole("button", { name: /Perbesar Makalah: Asas Budaya/ })
      .click();

    const dialog = page.locator("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("img")).toHaveAttribute(
      "alt",
      /halaman isi/i,
    );
    await expect(dialog.getByText(/Halaman isi.*1 \/ 2/)).toBeVisible();

    const geometry = await dialog.evaluate((element) => {
      const image = element.querySelector("img");
      const dialogBox = element.getBoundingClientRect();
      const imageBox = image?.getBoundingClientRect();

      return {
        dialogFits:
          dialogBox.top >= -1 &&
          dialogBox.bottom <= window.innerHeight + 1 &&
          dialogBox.left >= -1 &&
          dialogBox.right <= window.innerWidth + 1,
        noInternalScroll:
          element.scrollHeight <= element.clientHeight + 1 &&
          element.scrollWidth <= element.clientWidth + 1,
        imageFits: imageBox
          ? imageBox.top >= -1 &&
            imageBox.bottom <= window.innerHeight + 1 &&
            imageBox.left >= -1 &&
            imageBox.right <= window.innerWidth + 1
          : false,
        pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });

    expect(geometry.dialogFits).toBe(true);
    expect(geometry.noInternalScroll).toBe(true);
    expect(geometry.imageFits).toBe(true);
    expect(geometry.pageOverflow).toBeLessThanOrEqual(1);

    await dialog.getByRole("button", { name: "Contoh berikutnya" }).click();
    await expect(dialog.getByText(/Sampul.*2 \/ 2/)).toBeVisible();
    await expect(dialog.getByRole("img")).toHaveAttribute("alt", /sampul/i);
    await expect(
      dialog.getByText(/dokumen lengkap tidak disediakan/i),
    ).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
  }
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
