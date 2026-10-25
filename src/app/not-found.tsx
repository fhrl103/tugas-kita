import Link from "next/link";
import { Logo } from "@/components/logo";
import { focusRing } from "@/components/ui/styles";

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center px-5 py-16">
      <div className="max-w-md text-center">
        <div className="flex justify-center">
          <Logo />
        </div>
        <p className="mt-6 text-sm font-bold uppercase tracking-widest text-amber-600">
          404
        </p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
          Halaman tidak ditemukan
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Tautan yang kamu buka tidak tersedia atau pesanan sudah tidak ada.
        </p>
        <Link
          href="/"
          className={`mt-6 inline-flex items-center justify-center rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition duration-150 hover:bg-slate-800 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${focusRing}`}
        >
          Kembali ke beranda
        </Link>
      </div>
    </div>
  );
}
