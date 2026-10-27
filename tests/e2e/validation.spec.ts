import { expect, test } from "@playwright/test";
import { futureDate } from "./test-config";

test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.41" } });

// Form dikirim lewat browser (bukan request manual) supaya server action
// dan mekanisme Next.js dipakai persis seperti pengguna sungguhan.
// Pembatasan maxLength di form dilepas lewat JavaScript agar server yang diuji.
async function submitWithRawValues(
  page: import("@playwright/test").Page,
  values: Partial<Record<"title" | "contact" | "instructions", string>>,
) {
  await page.goto("/pesan");
  await page.evaluate(() => {
    for (const el of document.querySelectorAll<HTMLElement>("[maxlength]")) {
      el.removeAttribute("maxlength");
    }
  });

  await page.fill("#title", values.title ?? "Validasi E2E");
  await page.fill("#deadline", futureDate());
  await page.fill("#pages", "12");
  await page.fill("#client_contact", values.contact ?? "081234567890");
  await page.fill("#instructions", values.instructions ?? "");
  await page.getByRole("button", { name: "Kirim pesanan" }).click();
}

test("server menolak judul yang melewati batas meski maxLength dilepas", async ({
  page,
}) => {
  await submitWithRawValues(page, { title: "a".repeat(201) });
  await expect(page.getByText("Judul maksimal 200 karakter.")).toBeVisible();
  await expect(page).toHaveURL(/\/pesan$/);
});

test("server menolak nomor WA yang tidak valid", async ({ page }) => {
  await submitWithRawValues(page, { contact: "bukan-nomor" });
  await expect(
    page.getByText("Nomor WhatsApp tidak valid. Gunakan format 08xxxxxxxxxx."),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/pesan$/);
});

test("server menolak instruksi yang terlalu panjang", async ({ page }) => {
  await submitWithRawValues(page, { instructions: "x".repeat(5001) });
  await expect(
    page.getByText("Instruksi dosen maksimal 5000 karakter."),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/pesan$/);
});

test("input yang valid tetap diterima setelah validasi ditambahkan", async ({
  page,
}) => {
  await submitWithRawValues(page, {
    title: "Validasi  E2E   normal",
    contact: "+62 812-3456-7890",
  });
  await expect(page).toHaveURL(/\/pesan\/[0-9a-f-]+\?baru=1$/);
  await expect(page.getByText("Validasi E2E normal")).toBeVisible();
});
