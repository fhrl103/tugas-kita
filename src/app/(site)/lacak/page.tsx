import type { Metadata } from "next";
import { TrackingForm } from "@/components/tracking-form";

export const metadata: Metadata = {
  title: "Lacak pesanan",
  description: "Cek status pesananmu dengan kode pesanan dan 4 digit WhatsApp.",
};

export default function TrackPage() {
  return (
    <div className="mx-auto max-w-xl px-5 py-12 sm:py-16">
      <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
        Lacak pesanan
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        Masukkan kode pesanan dari halaman konfirmasi atau pesan WhatsApp, lalu
        4 digit terakhir nomor WhatsApp yang kamu daftarkan.
      </p>

      <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <TrackingForm />
      </div>
    </div>
  );
}
