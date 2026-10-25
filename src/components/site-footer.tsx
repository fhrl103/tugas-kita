import Link from "next/link";
import { Logo } from "./logo";

const linkClass =
  "rounded-sm transition hover:text-white active:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-slate-900/10 bg-slate-950 text-slate-300">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <div className="flex items-center gap-2.5">
            <Logo className="bg-white/10 text-amber-300" />
            <span className="text-lg font-extrabold tracking-tight text-white">
              TugasKita
            </span>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
            Teman akademik untuk membantu menyusun, merapikan, dan
            menyunting tugas kuliah. Dikerjakan dengan proses transparan dan
            sumber yang bisa diperiksa.
          </p>
        </div>

        <div>
          <h4 className="text-sm font-semibold text-white">Layanan</h4>
          <ul className="mt-3 space-y-2 text-sm text-slate-400">
            <li>
              <Link className={linkClass} href="/#paket">
                Makalah Hemat
              </Link>
            </li>
            <li>
              <Link className={linkClass} href="/#paket">
                Makalah Standar
              </Link>
            </li>
            <li>
              <Link className={linkClass} href="/#paket">
                Makalah Plus
              </Link>
            </li>
            <li>
              <Link className={linkClass} href="/#paket">
                PPT dari Makalah
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-semibold text-white">Informasi</h4>
          <ul className="mt-3 space-y-2 text-sm text-slate-400">
            <li>
              <Link className={linkClass} href="/#cara-kerja">
                Cara kerja
              </Link>
            </li>
            <li>
              <Link className={linkClass} href="/#faq">
                FAQ
              </Link>
            </li>
            <li>
              <Link className={linkClass} href="/pesan">
                Pesan sekarang
              </Link>
            </li>
            <li>
              <Link className={linkClass} href="/admin">
                Area pengelola
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© TugasKita. Semua hak dilindungi.</p>
          <p>
            Gunakan layanan secara bertanggung jawab dan sesuai ketentuan
            kampus.
          </p>
        </div>
      </div>
    </footer>
  );
}
