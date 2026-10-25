import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { OrderForm } from "@/components/order-form";
import { focusRing } from "@/components/ui/styles";

export const metadata: Metadata = {
  title: "Pesan layanan",
  description:
    "Isi judul, tenggat, dan paket. Pembayaran dilakukan setelah draf setengah jadi dikirim.",
};

function todayInputValue(): string {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
}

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
          Cukup isi judul dan tenggat. Detail lain bisa menyusul lewat
          WhatsApp. Tidak perlu bayar di awal — pembayaran dilakukan setelah
          draf setengah jadi dikirim.
        </p>
      </div>

      <div className="mt-10">
        <OrderForm initialPackage={params.paket} minDate={todayInputValue()} />
      </div>
    </div>
  );
}
