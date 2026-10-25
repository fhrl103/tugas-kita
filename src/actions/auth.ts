"use server";

import { redirect } from "next/navigation";
import {
  checkPassword,
  endAdminSession,
  isAdminConfigured,
  startAdminSession,
} from "@/lib/auth";
import { recordAuthEvent } from "@/lib/audit";
import { checkRateLimit, resetRateLimit } from "@/lib/rate-limit";
import { getRequestMeta } from "@/lib/request";
import { getTotpStatus, isTotpRequired, matchTotpStep } from "@/lib/totp";
import { consumeTotpStep } from "@/lib/totp-replay";

export type LoginState = { error?: string };

const LOGIN_LIMIT = 5;
const LOGIN_WINDOW_SECONDS = 15 * 60;

export async function loginAction(
  _prevState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const { ipHash, userAgent } = await getRequestMeta();
  const rateLimitKey = `login:${ipHash}`;
  const rate = await checkRateLimit(
    rateLimitKey,
    LOGIN_LIMIT,
    LOGIN_WINDOW_SECONDS,
  );

  if (!rate.allowed) {
    await recordAuthEvent(
      "login_blocked",
      ipHash,
      "Percobaan login melebihi batas.",
      userAgent,
    );
    const minutes = Math.max(1, Math.ceil(rate.retryAfterSeconds / 60));
    return {
      error: `Terlalu banyak percobaan login. Coba lagi dalam ${minutes} menit.`,
    };
  }

  if (!isAdminConfigured()) {
    await recordAuthEvent(
      "login_failed",
      ipHash,
      "ADMIN_PASSWORD atau SESSION_SECRET belum dikonfigurasi.",
      userAgent,
    );
    return { error: "Login sedang tidak tersedia." };
  }

  const totpStatus = getTotpStatus();
  if (totpStatus === "invalid") {
    await recordAuthEvent(
      "login_failed",
      ipHash,
      "ADMIN_TOTP_SECRET tidak valid.",
      userAgent,
    );
    return { error: "Login sedang tidak tersedia." };
  }

  // Fail-closed: di production, 2FA tidak boleh dilewati. Ditolak sebelum
  // password diperiksa supaya tidak ada tebakan password tanpa 2FA.
  if (totpStatus === "disabled" && isTotpRequired()) {
    await recordAuthEvent(
      "login_failed",
      ipHash,
      "Login ditolak: 2FA wajib di production tetapi ADMIN_TOTP_SECRET kosong.",
      userAgent,
    );
    return {
      error:
        "Login admin terkunci: 2FA wajib aktif di production. Hubungi operator.",
    };
  }

  const password = String(formData.get("password") ?? "");
  if (!checkPassword(password)) {
    await recordAuthEvent("login_failed", ipHash, "Password salah.", userAgent);
    return {
      error:
        totpStatus === "enabled"
          ? "Password atau kode 2FA salah. Coba lagi."
          : "Password salah. Coba lagi.",
    };
  }

  if (totpStatus === "enabled") {
    const code = String(formData.get("totp") ?? "");
    const step = matchTotpStep(code);
    if (step === null) {
      await recordAuthEvent(
        "login_failed",
        ipHash,
        "Kode 2FA salah.",
        userAgent,
      );
      return { error: "Password atau kode 2FA salah. Coba lagi." };
    }

    let fresh: boolean;
    try {
      fresh = await consumeTotpStep(step);
    } catch (error) {
      console.error("[totp] gagal menyimpan state replay:", error);
      return { error: "Login sedang tidak tersedia. Coba lagi sebentar." };
    }

    if (!fresh) {
      await recordAuthEvent(
        "login_failed",
        ipHash,
        "Kode 2FA sudah pernah dipakai (replay).",
        userAgent,
      );
      return {
        error:
          "Kode 2FA ini sudah dipakai. Tunggu kode baru di aplikasi authenticator.",
      };
    }
  }

  await resetRateLimit(rateLimitKey);
  await recordAuthEvent(
    "login_success",
    ipHash,
    totpStatus === "enabled" ? "Login berhasil (2FA)." : "Login berhasil.",
    userAgent,
  );
  await startAdminSession();
  redirect("/admin");
}

export async function logoutAction(): Promise<void> {
  await endAdminSession();
  redirect("/admin/login");
}
