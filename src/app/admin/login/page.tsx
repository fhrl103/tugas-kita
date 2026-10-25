import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { isAdmin } from "@/lib/auth";
import { getTotpStatus } from "@/lib/totp";
import { LoginForm } from "@/components/admin/login-form";
import { Logo } from "@/components/logo";
import { focusRing } from "@/components/ui/styles";

export const metadata: Metadata = {
  title: "Masuk admin",
};

export const instant = false;

export default async function AdminLoginPage() {
  await connection();
  if (await isAdmin()) redirect("/admin");

  const totpEnabled = getTotpStatus() === "enabled";

  return (
    <div className="grid min-h-screen place-items-center px-5 py-16">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2.5">
          <Logo />
          <div>
            <p className="text-base font-extrabold tracking-tight text-slate-900">
              TugasKita
            </p>
            <p className="text-xs text-slate-500">Area pengelola</p>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Masuk admin
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Halaman ini hanya untuk operator.
          </p>
          <div className="mt-5">
            <LoginForm totpEnabled={totpEnabled} />
          </div>
        </div>

        <p className="mt-5 text-center text-sm text-slate-500">
          <Link
            href="/"
            className={`rounded-sm font-medium text-slate-700 transition hover:text-slate-900 hover:underline active:opacity-60 motion-reduce:transition-none ${focusRing}`}
          >
            ← Kembali ke situs
          </Link>
        </p>
      </div>
    </div>
  );
}
