import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.25" } });

test("login diblokir sementara setelah 5 percobaan gagal", async ({ page }) => {
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    await login(page, "password-yang-salah");
    await expect(page.getByText("Password salah. Coba lagi.")).toBeVisible();
  }

  await login(page, "password-yang-salah");
  await expect(page.getByText(/Terlalu banyak percobaan login/)).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/login/);
});
