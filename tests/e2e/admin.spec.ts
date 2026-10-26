import { expect, test } from "@playwright/test";
import { adminOrderPath, createOrder, login } from "./helpers";

test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.22" } });
test.describe.configure({ mode: "serial" });

test("admin tanpa sesi diarahkan ke halaman login", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
  await expect(
    page.getByRole("heading", { name: "Masuk admin" }),
  ).toBeVisible();
});

test("password salah ditolak", async ({ page }) => {
  await login(page, "password-yang-salah");
  await expect(page.getByText("Password salah. Coba lagi.")).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("admin dapat login dan menjalankan seluruh alur pesanan", async ({
  page,
}) => {
  const { title, path } = await createOrder(page);

  await login(page);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByText("2FA nonaktif")).toBeVisible();

  await page.goto(adminOrderPath(path));
  await expect(page.getByText(title)).toBeVisible();
  await expect(page.getByText("Baru", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Mulai kerjakan" }).click();
  await expect(page.getByText("Diproses", { exact: true }).first()).toBeVisible();

  await page
    .getByRole("button", { name: "Tandai draf setengah dikirim" })
    .click();
  await expect(
    page.getByText("Setengah jadi", { exact: true }).first(),
  ).toBeVisible();

  await page
    .getByRole("button", { name: "Konfirmasi pembayaran" })
    .click();
  await expect(page.getByText("Dibayar", { exact: true }).first()).toBeVisible();

  const quotaCard = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Kuota revisi" }) });
  await expect(quotaCard).toContainText(/0\s*\/\s*1/);

  await page
    .getByRole("button", { name: "Tambah 1 kuota (Rp10.000)" })
    .click();
  await expect(quotaCard).toContainText(/0\s*\/\s*2/);

  await page
    .getByRole("button", { name: "Catat 1 revisi terpakai" })
    .click();
  await expect(quotaCard).toContainText(/1\s*\/\s*2/);

  await page.getByRole("button", { name: "Masuk revisi" }).click();
  await expect(page.getByText("Revisi", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Tandai selesai" }).click();
  await expect(page.getByText("Selesai", { exact: true }).first()).toBeVisible();

  await page.goto(path);
  await expect(page.getByText("Selesai", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/1\s*\/\s*2\s*terpakai/)).toBeVisible();
});

test("tombol update WhatsApp mengikuti status pesanan", async ({ page }) => {
  const { title, path } = await createOrder(page);

  await login(page);
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto(adminOrderPath(path));
  await expect(page.getByText(title)).toBeVisible();

  const updateLink = page.getByRole("link", { name: "Kirim update via WA" });
  const decodedHref = async () =>
    decodeURIComponent((await updateLink.getAttribute("href")) ?? "");

  await expect(updateLink).toHaveCount(0);

  await page.getByRole("button", { name: "Mulai kerjakan" }).click();
  await expect(updateLink).toBeVisible();
  await expect(updateLink).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/6281234567890\?text=/,
  );
  await expect(updateLink).toHaveAttribute("target", "_blank");
  await expect(updateLink).toHaveAttribute("rel", /noopener/);
  await expect.poll(decodedHref).toContain("sedang kami kerjakan");

  await page
    .getByRole("button", { name: "Tandai draf setengah dikirim" })
    .click();
  await expect.poll(decodedHref).toContain(
    "Selesaikan pembayaran untuk mendapatkan dokumen lengkapnya",
  );

  await page.getByRole("button", { name: "Konfirmasi pembayaran" }).click();
  await expect.poll(decodedHref).toContain("sudah kami terima");

  await page.getByRole("button", { name: "Masuk revisi" }).click();
  await expect(updateLink).toHaveCount(0);

  await page.getByRole("button", { name: "Tandai selesai" }).click();
  await expect.poll(decodedHref).toContain("ulasan singkat");
  const selesaiText = await decodedHref();
  expect(selesaiText).toContain("nama disamarkan");
  expect(selesaiText).toMatch(/TK-[A-Z2-9]{6}/);
  expect(selesaiText).toContain("/lacak");
});
