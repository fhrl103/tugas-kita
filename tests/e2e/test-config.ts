export const E2E_PASSWORD = "e2e-admin-password";
export const E2E_SESSION_SECRET = "e2e-session-secret-0123456789abcdef";
export const E2E_TOTP_SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";

export function futureDate(days = 14): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

export function uniqueTitle(prefix = "E2E"): string {
  return `${prefix} ${Date.now()} ${Math.random().toString(36).slice(2, 8)}`;
}
