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

  const password = String(formData.get("password") ?? "");
  if (!checkPassword(password)) {
    await recordAuthEvent("login_failed", ipHash, "Password salah.", userAgent);
    return { error: "Password salah. Coba lagi." };
  }

  await resetRateLimit(rateLimitKey);
  await recordAuthEvent("login_success", ipHash, "Login berhasil.", userAgent);
  await startAdminSession();
  redirect("/admin");
}

export async function logoutAction(): Promise<void> {
  await endAdminSession();
  redirect("/admin/login");
}
