import { defineConfig, devices } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  E2E_APP_URL,
  E2E_PASSWORD,
  E2E_SESSION_SECRET,
  E2E_TELEGRAM_CHAT_ID,
  E2E_TELEGRAM_TOKEN,
  E2E_TOTP_SECRET,
  TELEGRAM_STUB_FILE,
  TELEGRAM_STUB_PORT,
  TELEGRAM_STUB_URL,
} from "./tests/e2e/test-config";

const dataDir = (port: number) => join(tmpdir(), `tugaskita-e2e-${port}`);

const baseEnv = {
  ADMIN_PASSWORD: E2E_PASSWORD,
  SESSION_SECRET: E2E_SESSION_SECRET,
  ADMIN_TOTP_SECRET: "",
  SUPABASE_URL: "",
  SUPABASE_SERVICE_ROLE_KEY: "",
  BANK_NAME: "BCA",
  BANK_ACCOUNT: "1234567890",
  ACCOUNT_NAME: "TugasKita E2E",
  WHATSAPP_NUMBER: "6281234567890",
  TELEGRAM_BOT_TOKEN: E2E_TELEGRAM_TOKEN,
  TELEGRAM_CHAT_ID: E2E_TELEGRAM_CHAT_ID,
  TELEGRAM_API_BASE: TELEGRAM_STUB_URL,
  APP_URL: E2E_APP_URL,
};

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never" }]]
    : [["list"], ["html", { open: "never" }]],
  timeout: 45_000,
  expect: {
    timeout: 7_000,
  },
  use: {
    baseURL: "http://localhost:3100",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "password",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: /2fa(-required)?\.spec\.ts/,
    },
    {
      name: "totp",
      use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:3101" },
      testMatch: /2fa\.spec\.ts/,
    },
    {
      name: "totp-required",
      use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:3102" },
      testMatch: /2fa-required\.spec\.ts/,
    },
  ],
  webServer: [
    {
      // Stub Telegram: harus hidup sebelum server Next mengirim notifikasi.
      command: "node scripts/telegram-stub.mjs",
      url: `${TELEGRAM_STUB_URL}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 20_000,
      env: {
        TELEGRAM_STUB_PORT: String(TELEGRAM_STUB_PORT),
        TELEGRAM_STUB_FILE,
      },
    },
    {
      command: "npx next start -p 3100",
      url: "http://localhost:3100",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        ...baseEnv,
        // Server ini sengaja tanpa 2FA; hanya untuk pengujian otomatis.
        ADMIN_REQUIRE_2FA: "false",
        LOCAL_DATA_DIR: dataDir(3100),
      },
    },
    {
      command: "npx next start -p 3101",
      url: "http://localhost:3101",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        ...baseEnv,
        ADMIN_TOTP_SECRET: E2E_TOTP_SECRET,
        LOCAL_DATA_DIR: dataDir(3101),
      },
    },
    {
      // Production tanpa secret 2FA: login harus ditolak (fail-closed).
      command: "npx next start -p 3102",
      url: "http://localhost:3102",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        ...baseEnv,
        LOCAL_DATA_DIR: dataDir(3102),
      },
    },
  ],
});
