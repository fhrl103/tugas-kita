import { expect, test } from "@playwright/test";
import { Secret, TOTP } from "otpauth";
import { E2E_PASSWORD, E2E_TOTP_SECRET } from "./test-config";
import { login } from "./helpers";

test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.24" } });

function currentCode(): string {
  return new TOTP({
    issuer: "TugasKita",
    label: "admin",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(E2E_TOTP_SECRET),
  }).generate();
}

test("form login menampilkan kolom 2FA saat aktif", async ({ page }) => {
  await page.goto("/admin/login");
  await expect(page.getByLabel("Kode 2FA")).toBeVisible();
  await expect(page.getByText("6 digit dari aplikasi authenticator.")).toBeVisible();
});

test("kode 2FA salah ditolak", async ({ page }) => {
  const current = currentCode();
  const wrong = current === "000000" ? "111111" : "000000";

  await login(page, E2E_PASSWORD, wrong);
  await expect(
    page.getByText("Password atau kode 2FA salah. Coba lagi."),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/login/);
});

// Satu kode dipakai dua kali dalam satu test. Dengan begitu hasilnya tidak
// bergantung pada batas 30 detik: login pertama harus lolos, login kedua
// dengan kode yang sama harus ditolak sebagai replay.
test("login dengan kode 2FA benar berhasil, lalu kode yang sama ditolak", async ({
  page,
  context,
}) => {
  const code = currentCode();

  await login(page, E2E_PASSWORD, code);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByText("2FA aktif")).toBeVisible();
  await expect(page.getByText("Login berhasil (2FA)")).toBeVisible();

  await context.clearCookies();

  await login(page, E2E_PASSWORD, code);
  await expect(
    page.getByText(
      "Kode 2FA ini sudah dipakai. Tunggu kode baru di aplikasi authenticator.",
    ),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/login/);
});
