import { expect, test, type Page } from "@playwright/test";
import { adminOrderPath, createOrder, login } from "./helpers";
import { futureDate, rushDeadline, uniqueTitle } from "./test-config";

test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.24" } });
test.describe.configure({ mode: "serial" });

function ordersTable(page: Page) {
  return page.getByTestId("orders-table");
}

function orderRow(page: Page, title: string) {
  return ordersTable(page).locator("tbody tr").filter({ hasText: title });
}

async function orderRowIndex(page: Page, title: string): Promise<number> {
  return ordersTable(page)
    .locator("tbody tr")
    .evaluateAll(
      (rows, needle) =>
        rows.findIndex((row) => row.textContent?.includes(needle)),
      title,
    );
}

async function revenueValue(page: Page): Promise<number> {
  const card = page.getByTestId("stat-revenue");
  const text = await card.locator("p").nth(1).innerText();
  return Number(text.replace(/[^\d]/g, ""));
}

test("penanda tenggat tampil, daftar bisa diurutkan dan disaring kilat", async ({
  page,
}) => {
  const rush = await createOrder(page, uniqueTitle("Kilat"), {
    deadline: rushDeadline(1),
  });
  const twoDays = await createOrder(page, uniqueTitle("Dua Hari"), {
    deadline: rushDeadline(2),
  });
  const normal = await createOrder(page, uniqueTitle("Normal"), {
    deadline: futureDate(10),
  });

  await login(page);
  await expect(page).toHaveURL(/\/admin$/);

  // Penanda ditulis lengkap, bukan hanya warna.
  await expect(orderRow(page, rush.title)).toContainText("Jatuh tempo besok");
  await expect(orderRow(page, twoDays.title)).toContainText("Sisa 2 hari");
  await expect(
    orderRow(page, normal.title).getByTestId("deadline-marker"),
  ).toHaveCount(0);

  // Urutan bawaan: yang paling baru dibuat di atas.
  expect(await orderRowIndex(page, normal.title)).toBeLessThan(
    await orderRowIndex(page, rush.title),
  );

  // Urutkan paling mendesak: tenggat terdekat naik ke atas.
  await page.getByRole("link", { name: "Paling mendesak", exact: true }).click();
  await expect(page).toHaveURL(/sort=tenggat/);
  expect(await orderRowIndex(page, rush.title)).toBeLessThan(
    await orderRowIndex(page, normal.title),
  );

  // Saring kilat: hanya pesanan bertanda kilat yang tersisa.
  await page.getByRole("link", { name: /^Kilat \(/ }).click();
  await expect(page).toHaveURL(/kilat=1/);
  await expect(page).toHaveURL(/sort=tenggat/);
  await expect(orderRow(page, rush.title)).toHaveCount(1);
  await expect(orderRow(page, normal.title)).toHaveCount(0);

  // Klik lagi mematikan filter kilat.
  await page.getByRole("link", { name: /^Kilat \(/ }).click();
  await expect(page).not.toHaveURL(/kilat=1/);
  await expect(orderRow(page, normal.title)).toHaveCount(1);

  // Halaman detail juga menampilkan penanda yang sama.
  await page.goto(adminOrderPath(rush.path));
  await expect(page.getByTestId("deadline-marker")).toContainText(
    "Jatuh tempo besok",
  );

  // Pesanan yang sudah selesai tidak lagi diberi penanda.
  await page.getByRole("button", { name: "Mulai kerjakan" }).click();
  await page
    .getByRole("button", { name: "Tandai draf setengah dikirim" })
    .click();
  await page.getByRole("button", { name: "Konfirmasi pembayaran" }).click();
  await page.getByRole("button", { name: "Tandai selesai" }).click();
  await expect(page.getByText("Selesai", { exact: true }).first()).toBeVisible();

  await page.goto("/admin");
  await expect(orderRow(page, rush.title)).toContainText("Selesai");
  await expect(
    orderRow(page, rush.title).getByTestId("deadline-marker"),
  ).toHaveCount(0);
  // Pesanan lain yang belum selesai tetap ditandai.
  await expect(orderRow(page, twoDays.title)).toContainText("Sisa 2 hari");
});

test("ringkasan statistik mengikuti periode dan pembayaran", async ({ page }) => {
  await login(page);
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin");
  await expect(page.getByTestId("stat-revenue")).toBeVisible();

  // Ringkasan bisa dibaca sebelum ada perubahan.
  const before = await revenueValue(page);
  await expect(page.getByTestId("stats-notes")).toContainText(
    "Angka dihitung dari",
  );
  await expect(page.getByTestId("status-counts")).toContainText("Dibayar");
  await expect(page.getByTestId("revenue-by-package")).toContainText(
    "Makalah Standar",
  );
  // Sudah ada pesanan selesai dari test sebelumnya, jadi rata-rata terisi.
  await expect(page.getByTestId("stat-completion")).not.toContainText(
    "Belum ada data",
  );

  // Pesanan baru yang kemudian dibayar harus menambah pendapatan sebesar
  // total yang tersimpan (Standar 12 halaman tanpa kilat = Rp 30.000).
  const paid = await createOrder(page, uniqueTitle("Statistik"), {
    deadline: futureDate(5),
    pages: "12",
  });

  await page.goto(adminOrderPath(paid.path));
  await page.getByRole("button", { name: "Mulai kerjakan" }).click();
  await page
    .getByRole("button", { name: "Tandai draf setengah dikirim" })
    .click();
  await page.getByRole("button", { name: "Konfirmasi pembayaran" }).click();
  await expect(page.getByText("Dibayar", { exact: true }).first()).toBeVisible();

  await page.goto("/admin");
  await expect.poll(async () => revenueValue(page)).toBe(before + 30000);

  // Pilihan periode bekerja dan angkanya konsisten untuk data hari ini.
  await page.getByRole("link", { name: "30 hari terakhir" }).click();
  await expect(page).toHaveURL(/periode=30hari/);
  await expect.poll(async () => revenueValue(page)).toBe(before + 30000);

  await page.getByRole("link", { name: "Semua", exact: true }).click();
  await expect(page).toHaveURL(/periode=semua/);
  await expect.poll(async () => revenueValue(page)).toBe(before + 30000);

  await page.getByRole("link", { name: "Bulan ini" }).click();
  await expect(page).not.toHaveURL(/periode=/);
  await expect.poll(async () => revenueValue(page)).toBe(before + 30000);
});
