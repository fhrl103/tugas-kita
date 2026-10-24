import Link from "next/link";
import { Logo } from "./logo";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-900/5 bg-[#fdfbf3]/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link href="/" className="flex items-center gap-2.5">
          <Logo />
          <span className="text-lg font-extrabold tracking-tight text-slate-900">
            TugasKita
          </span>
        </Link>

        <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
          <Link className="transition hover:text-slate-900" href="/#paket">
            Paket
          </Link>
          <Link className="transition hover:text-slate-900" href="/#cara-kerja">
            Cara kerja
          </Link>
          <Link className="transition hover:text-slate-900" href="/#faq">
            FAQ
          </Link>
          <Link className="transition hover:text-slate-900" href="/lacak">
            Lacak pesanan
          </Link>
        </nav>

        <Link
          href="/pesan"
          className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
        >
          Pesan sekarang
        </Link>
      </div>
    </header>
  );
}
