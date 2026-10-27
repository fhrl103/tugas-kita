import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { OrderForm } from "@/components/order-form";
import { focusRing } from "@/components/ui/styles";
import { jakartaDate } from "@/lib/dates";

export const metadata: Metadata = {
  title: "Pesan layanan",
  description:
    "Isi judul, tenggat, dan jumlah halaman. Pembayaran dilakukan setelah draf setengah jadi dikirim.",
};

export const instant = false;

export default async function PesanPage({
  searchParams,
}: {
  searchParams: Promise<{ paket?: string }>;
}) {
  const params = await searchParams;
  await connection();

  return (
    <div className="mx-auto max-w-6xl px-5 py-12 sm:py-16">
      <Link
        href="/"
        className={`inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-slate-500 transition hover:text-slate-900 active:opacity-60 motion-reduce:transition-none ${focusRing}`}
      >
        <ArrowLeft className="h-4 w-4" />
        Kembali ke beranda
      </Link>

      <div className="mt-6 max-w-2xl">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          Pesan layanan
        </h1>
        <p className="mt-3 text-slate-600">
          Cukup isi{" "}
          <span className="underline underline-offset-2">judul</span>,{" "}
          <span className="underline underline-offset-2">tenggat</span>, dan{" "}
          <span className="underline underline-offset-2">jumlah halaman</span>.
          Detail lain bisa menyusul lewat WhatsApp. Tidak perlu bayar di awal —
          pembayaran dilakukan setelah draf setengah jadi dikirim.
        </p>
        <p className="mt-2 text-sm font-semibold text-slate-700 underline underline-offset-2">
          Kerahasiaan dan privasi kamu adalah komitmen kami.
        </p>
      </div>

      <div className="mt-10">
        <OrderForm
          initialPackage={params.paket}
          minDate={jakartaDate(new Date())}
        />
      </div>
    </div>
  );
}
