import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Clock,
  MessageCircle,
} from "lucide-react";
import { getOrder } from "@/lib/db";
import { hasOrderAccess } from "@/lib/order-access";
import { formatRupiah, getPackage } from "@/lib/packages";
import { StatusBadge } from "@/components/status-badge";
import { StatusTimeline } from "@/components/status-timeline";
import { OrderAccessForm } from "@/components/order-access-form";
import { focusRing } from "@/components/ui/styles";


export const metadata: Metadata = {
  title: "Status pesanan",
  // Detail pesanan berisi data pribadi: jangan pernah diindeks mesin pencari.
  robots: { index: false, follow: false },
};

function formatDate(value: string): string {
  if (!value) return "-";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatDateTime(value: string | null): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const instant = false;

export default async function OrderStatusPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ baru?: string }>;
}) {
  const { id } = await params;
  const { baru } = await searchParams;
  await connection();

  // Id pesanan di URL bukan bukti kepemilikan. Sebelum cookie akses yang
  // bertanda tangan ada, jangan baca atau kirim data pesanan sama sekali.
  if (!(await hasOrderAccess(id))) {
    return (
      <div className="mx-auto max-w-xl px-5 py-12 sm:py-16">
        <Link
          href="/"
          className={`inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-slate-500 transition hover:text-slate-900 active:opacity-60 motion-reduce:transition-none ${focusRing}`}
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke beranda
        </Link>

        <h1 className="mt-6 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Verifikasi akses pesanan
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Halaman ini berisi detail pesananmu. Masukkan kode pelacakan dan 4
          digit terakhir nomor WhatsApp yang dipakai saat memesan untuk
          membukanya.
        </p>

        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <OrderAccessForm orderId={id} />
        </div>

        <p className="mt-4 text-xs leading-relaxed text-slate-500">
          Kode pelacakan dikirim saat pesanan dibuat. Kalau kodenya hilang,
          hubungi kami lewat WhatsApp dari halaman{" "}
          <Link
            href="/lacak"
            className={`rounded-sm font-semibold underline active:opacity-60 ${focusRing}`}
          >
            Lacak pesanan
          </Link>
          .
        </p>
      </div>
    );
  }

  const order = await getOrder(id);
  if (!order) notFound();

  const pkg = getPackage(order.package_id);
  const shortId = order.id.slice(0, 8).toUpperCase();

  const bank = {
    name: process.env.BANK_NAME || "BCA",
    account: process.env.BANK_ACCOUNT || "1234567890",
    holder: process.env.ACCOUNT_NAME || "Nama Pemilik Rekening",
  };
  const whatsappNumber = process.env.WHATSAPP_NUMBER || "6281234567890";

  const waText = encodeURIComponent(
    `Halo TugasKita, saya ingin menanyakan pesanan #${shortId} — ${order.title}.`,
  );
  const waLink = `https://wa.me/${whatsappNumber}?text=${waText}`;

  const awaitingPayment =
    order.status === "setengah_jadi" ||
    (order.status === "baru" && !order.payment_confirmed_at) ||
    order.status === "diproses";

  return (
    <div className="mx-auto max-w-6xl px-5 py-12 sm:py-16">
      <Link
        href="/"
        className={`inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-slate-500 transition hover:text-slate-900 active:opacity-60 motion-reduce:transition-none ${focusRing}`}
      >
        <ArrowLeft className="h-4 w-4" />
        Kembali ke beranda
      </Link>

      {baru === "1" ? (
        <div className="mt-6 space-y-2 rounded-xl bg-emerald-50 px-4 py-3.5 text-sm text-emerald-800 ring-1 ring-inset ring-emerald-200">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Pesanan berhasil dibuat. Simpan kode pelacakan di bawah ini untuk
              mengecek status pesananmu di halaman{" "}
              <Link
                href="/lacak"
                className={`rounded-sm font-semibold underline active:opacity-60 ${focusRing}`}
              >
                Lacak pesanan
              </Link>
              .
            </p>
          </div>
          {order.tracking_code ? (
            <p className="pl-7">
              Kode pelacakan:{" "}
              <span className="font-mono text-base font-bold tracking-wider">
                {order.tracking_code}
              </span>
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Pesanan #{shortId}
        </h1>
        <StatusBadge status={order.status} />
      </div>
      <p className="mt-2 text-sm text-slate-600">{order.title}</p>

      <div className="mt-8">
        <StatusTimeline status={order.status} />
      </div>

      <div className="mt-10 grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
              Detail pesanan
            </h2>
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-slate-500">Paket</dt>
                <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                  {pkg?.name ?? order.package_id}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Tenggat waktu
                </dt>
                <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                  {formatDate(order.deadline)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Nama</dt>
                <dd className="mt-0.5 text-sm text-slate-900">
                  {order.client_name || "-"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  WhatsApp
                </dt>
                <dd className="mt-0.5 text-sm text-slate-900">
                  {order.client_contact}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500">
                  Instruksi dosen
                </dt>
                <dd className="mt-0.5 whitespace-pre-line text-sm leading-relaxed text-slate-900">
                  {order.instructions || "-"}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500">
                  Sumber wajib
                </dt>
                <dd className="mt-0.5 whitespace-pre-line text-sm leading-relaxed text-slate-900">
                  {order.sources || "-"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Panjang tulisan
                </dt>
                <dd className="mt-0.5 text-sm text-slate-900">
                  {order.length || "-"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Dibuat pada
                </dt>
                <dd className="mt-0.5 text-sm text-slate-900">
                  {formatDateTime(order.created_at)}
                </dd>
              </div>
              {order.notes ? (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium text-slate-500">
                    Catatan tambahan
                  </dt>
                  <dd className="mt-0.5 whitespace-pre-line text-sm leading-relaxed text-slate-900">
                    {order.notes}
                  </dd>
                </div>
              ) : null}
            </dl>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-slate-500" />
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
                Riwayat status
              </h2>
            </div>
            <ol className="mt-4 space-y-3">
              {order.history.map((event, index) => (
                <li key={`${event.at}-${index}`} className="flex gap-3">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-slate-300" />
                  <div>
                    <p className="text-sm font-medium text-slate-800">
                      {event.note ?? event.status}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDateTime(event.at)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
              Ringkasan
            </h2>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-sm text-slate-600">Total</span>
              <span className="text-2xl font-extrabold tracking-tight text-slate-900">
                {formatRupiah(order.price)}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
              <span>Kuota revisi</span>
              <span className="font-semibold text-slate-700">
                {order.revisions_used} / {order.revisions_quota} terpakai
              </span>
            </div>
            <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-500">
              Draf setengah jadi tidak mengurangi kuota revisi. Kuota tetap
              utuh untuk file final.
            </p>
          </section>

          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
            <div className="flex items-center gap-2">
              <Banknote className="h-4 w-4 text-amber-700" />
              <h2 className="text-sm font-bold uppercase tracking-wide text-amber-800">
                Pembayaran manual
              </h2>
            </div>

            {order.payment_confirmed_at ? (
              <div className="mt-3 rounded-xl bg-white px-3.5 py-3 text-sm text-emerald-800 ring-1 ring-inset ring-emerald-200">
                Pembayaran dikonfirmasi pada{" "}
                {formatDateTime(order.payment_confirmed_at)}.
              </div>
            ) : (
              <>
                <p className="mt-3 text-sm leading-relaxed text-amber-900">
                  {awaitingPayment
                    ? "Pembayaran dilakukan setelah draf setengah jadi dikirim. Setelah itu, transfer sesuai nominal dan kirim bukti lewat WhatsApp."
                    : "Pembayaran akan diaktifkan setelah draf setengah jadi dikirim."}
                </p>

                <dl className="mt-4 space-y-2 rounded-xl bg-white px-3.5 py-3 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Bank</dt>
                    <dd className="font-semibold text-slate-900">
                      {bank.name}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Nomor</dt>
                    <dd className="font-mono font-semibold text-slate-900">
                      {bank.account}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Atas nama</dt>
                    <dd className="font-semibold text-slate-900">
                      {bank.holder}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 border-t border-slate-100 pt-2">
                    <dt className="text-slate-500">Nominal</dt>
                    <dd className="font-bold text-slate-900">
                      {formatRupiah(order.price)}
                    </dd>
                  </div>
                </dl>
              </>
            )}

            <a
              href={waLink}
              target="_blank"
              rel="noopener noreferrer"
              className={`mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition duration-150 hover:bg-emerald-700 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${focusRing}`}
            >
              <MessageCircle className="h-4 w-4" />
              Hubungi via WhatsApp
            </a>
            <p className="mt-2 text-center text-[11px] text-amber-800/80">
              Sertakan nomor pesanan #{shortId} saat mengirim bukti transfer.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
