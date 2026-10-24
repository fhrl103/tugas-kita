import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test.use({ extraHTTPHeaders: { "x-forwarded-for": "198.51.100.23" } });

test("security headers terpasang di production", async ({ request }) => {
  const response = await request.get("/");
  expect(response.status()).toBe(200);

  const headers = response.headers();
  expect(headers["x-powered-by"]).toBeUndefined();
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
  expect(headers["permissions-policy"]).toContain("camera=()");
  expect(headers["strict-transport-security"]).toContain("max-age=63072000");

  const csp = headers["content-security-policy"];
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("base-uri 'self'");
  expect(csp).toContain("form-action 'self'");
});

test("cookie sesi memakai httpOnly, SameSite=Lax, dan Secure", async ({
  page,
  context,
}) => {
  await login(page);
  await expect(page).toHaveURL(/\/admin$/);

  const cookies = await context.cookies();
  const session = cookies.find((cookie) => cookie.name === "tk_admin");

  expect(session).toBeTruthy();
  expect(session?.httpOnly).toBe(true);
  expect(session?.sameSite).toBe("Lax");
  expect(session?.secure).toBe(true);
});

test("halaman publik tidak memakai cookie sesi admin", async ({
  context,
  page,
}) => {
  await page.goto("/");
  const cookies = await context.cookies();
  expect(cookies.some((cookie) => cookie.name === "tk_admin")).toBe(false);
});
