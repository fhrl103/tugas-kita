#!/usr/bin/env node

import { Secret, TOTP } from "otpauth";
import qrcode from "qrcode-terminal";

const secret = new Secret({ size: 20 });
const totp = new TOTP({
  issuer: "TugasKita",
  label: "admin",
  algorithm: "SHA1",
  digits: 6,
  period: 30,
  secret,
});

const uri = totp.toString();

console.log("\nTugasKita — setup admin 2FA\n");
console.log("1. Scan QR berikut dengan Google Authenticator / Authy / 1Password:\n");
qrcode.generate(uri, { small: true });

console.log("\n2. Atau masukkan secret ini secara manual:\n");
console.log(`   ${secret.base32}\n`);

console.log("3. Simpan secret sebagai environment variable (lokal & Vercel):\n");
console.log(`   ADMIN_TOTP_SECRET=${secret.base32}\n`);

console.log("4. Saat login admin, masukkan password lalu kode 6 digit dari aplikasi.\n");
console.log(
  "Peringatan: jangan bagikan secret ini. Jika hilang, hapus ADMIN_TOTP_SECRET",
);
console.log("untuk menonaktifkan 2FA, lalu login dan setup ulang.\n");
