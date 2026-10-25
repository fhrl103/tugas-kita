import Link from "next/link";
import { Logo } from "./logo";
import { ActionLink } from "@/components/ui/action-link";
import { focusRing } from "@/components/ui/styles";

const navLinkClass = `rounded-md transition hover:text-slate-900 active:opacity-60 ${focusRing}`;

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-900/5 bg-[#fdfbf3]/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link
          href="/"
          className={`flex items-center gap-2.5 rounded-lg transition active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${focusRing}`}
        >
          <Logo />
          <span className="text-lg font-extrabold tracking-tight text-slate-900">
            TugasKita
          </span>
        </Link>

        <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
          <Link className={navLinkClass} href="/#paket">
            Paket
          </Link>
          <Link className={navLinkClass} href="/#cara-kerja">
            Cara kerja
          </Link>
          <Link className={navLinkClass} href="/#faq">
            FAQ
          </Link>
          <Link className={navLinkClass} href="/lacak">
            Lacak pesanan
          </Link>
        </nav>

        <ActionLink
          href="/pesan"
          pendingLabel="Membuka..."
          className="min-w-[132px] rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800"
        >
          Pesan sekarang
        </ActionLink>
      </div>
    </header>
  );
}
