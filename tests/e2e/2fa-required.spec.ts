import { expect, test } from "@playwright/test";
import { E2E_PASSWORD } from "./test-config";
import { login } from "./helpers";

test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.26" } });

const BLOCKED = "Login admin terkunci: 2FA wajib aktif di production.";

test("login ditolak saat 2FA wajib tapi belum dikonfigurasi", async ({
  page,
  context,
}) => {
  await page.goto("/admin/login");
  await expect(page.getByLabel("Kode 2FA")).toHaveCount(0);

  await login(page, E2E_PASSWORD);
  await expect(page.getByText(BLOCKED, { exact: false })).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/login/);

  const cookies = await context.cookies();
  expect(cookies.some((cookie) => cookie.name === "tk_admin")).toBe(false);

  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
});
