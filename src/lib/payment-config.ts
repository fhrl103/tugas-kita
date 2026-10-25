export interface PaymentConfig {
  bankName: string | null;
  bankAccount: string | null;
  accountName: string | null;
  adminWhatsApp: string | null;
  missing: string[];
  configured: boolean;
}

/**
 * Membaca data pembayaran dari environment saat dipanggil. Tidak ada nilai
 * cadangan: jika variabel belum diisi, field-nya null dan namanya masuk
 * `missing`, supaya client tidak pernah melihat rekening palsu.
 */
export function getPaymentConfig(
  env: Record<string, string | undefined> = process.env,
): PaymentConfig {
  const read = (key: string): string | null => {
    const value = env[key]?.trim();
    return value ? value : null;
  };

  const bankName = read("BANK_NAME");
  const bankAccount = read("BANK_ACCOUNT");
  const accountName = read("ACCOUNT_NAME");
  const adminWhatsApp = read("WHATSAPP_NUMBER");

  const missing = [
    bankName ? null : "BANK_NAME",
    bankAccount ? null : "BANK_ACCOUNT",
    accountName ? null : "ACCOUNT_NAME",
    adminWhatsApp ? null : "WHATSAPP_NUMBER",
  ].filter((key): key is string => key !== null);

  return {
    bankName,
    bankAccount,
    accountName,
    adminWhatsApp,
    missing,
    configured: missing.length === 0,
  };
}
