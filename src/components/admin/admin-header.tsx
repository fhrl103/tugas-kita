import Link from "next/link";
import { ExternalLink, LogOut } from "lucide-react";
import { Logo } from "@/components/logo";
import { logoutAction } from "@/actions/auth";
import { ActionLink } from "@/components/ui/action-link";
import { SubmitButton } from "@/components/ui/submit-button";
import { focusRing } from "@/components/ui/styles";

export function AdminHeader() {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <div className="flex items-center gap-3">
          <Link
            href="/admin"
            className={`flex items-center gap-2.5 rounded-lg transition active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${focusRing}`}
          >
            <Logo />
            <span className="text-base font-extrabold tracking-tight text-slate-900">
              TugasKita
            </span>
          </Link>
          <span className="hidden rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 sm:inline">
            Admin
          </span>
        </div>

        <div className="flex items-center gap-2">
          <ActionLink
            href="/"
            aria-label="Lihat situs"
            pendingLabel="Membuka..."
            icon={<ExternalLink className="h-4 w-4" aria-hidden="true" />}
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <span className="hidden sm:inline">Lihat situs</span>
          </ActionLink>
          <form action={logoutAction}>
            <SubmitButton
              aria-label="Keluar"
              pendingLabel="Keluar..."
              icon={<LogOut className="h-4 w-4" aria-hidden="true" />}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700"
            >
              <span className="hidden sm:inline">Keluar</span>
            </SubmitButton>
          </form>
        </div>
      </div>
    </header>
  );
}
