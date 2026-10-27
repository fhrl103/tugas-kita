import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  MessageCircle,
  Minus,
  Plus,
  Wallet,
} from "lucide-react";
import { AdminHeader } from "@/components/admin/admin-header";
import { AdminOrderAttachments } from "@/components/admin/order-attachments";
import { DeadlineBadge } from "@/components/admin/deadline-badge";
import { PriceBreakdown, PricingFlags } from "@/components/price-breakdown";
import { StatusBadge } from "@/components/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { focusRing } from "@/components/ui/styles";
import {
  addRevisionAction,
  setStatusAction,
  consumeRevisionAction,
} from "@/actions/orders";
import {
  buildTrackingUrl,
  buildWhatsAppUpdateLink,
  isWhatsAppUpdateStatus,
  normalizeWhatsAppNumber,
} from "@/app/admin/_lib/whatsapp-update";
import { deadlineMarker } from "@/lib/admin-insights";
import { isAdmin } from "@/lib/auth";
import { jakartaDate } from "@/lib/dates";
import { getOrder } from "@/lib/db";
import { formatRupiah, getPackage, REVISION_ADDON_PRICE } from "@/lib/packages";
import { NEXT_STATUSES, STATUS_META } from "@/lib/status";
import type { Order, OrderStatus } from "@/lib/types";


export const metadata: Metadata = {
  title: "Detail pesanan",
};

const ACTION_LABEL: Record<OrderStatus, string> = {
  baru: "Kembalikan ke baru",
  diproses: "Mulai kerjakan",
  setengah_jadi: "Tandai draf setengah dikirim",
  dibayar: "Konfirmasi pembayaran",
  revisi: "Masuk revisi",
  selesai: "Tandai selesai",
  dibatalkan: "Batalkan pesanan",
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

function waContactHref(contact: string): string | null {
  const number = normalizeWhatsAppNumber(contact);
  return number ? `https://wa.me/${number}` : null;
}

export const instant = false;

type WhatsAppUpdateCard =
  | { kind: "hidden" }
  | { kind: "invalid-contact" }
  | { kind: "missing-origin" }
  | { kind: "missing-tracking-code" }
  | { kind: "ready"; href: string };

async function buildUpdateCard(
  order: Order,
  packageName: string | undefined,
): Promise<WhatsAppUpdateCard> {
  if (!isWhatsAppUpdateStatus(order.status)) return { kind: "hidden" };
  if (!normalizeWhatsAppNumber(order.client_contact)) {
    return { kind: "invalid-contact" };
  }

  const requestHeaders = await headers();
  const host =
    requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "https";
  const trackingUrl = host ? buildTrackingUrl(`${protocol}://${host}`) : null;
  if (!trackingUrl) return { kind: "missing-origin" };
  if (!order.tracking_code) return { kind: "missing-tracking-code" };

  const href = buildWhatsAppUpdateLink(order.client_contact, order.status, {
    clientName: order.client_name,
    packageName: packageName ?? order.package_id,
    trackingCode: order.tracking_code,
    trackingUrl,
  });
  return href ? { kind: "ready", href } : { kind: "invalid-contact" };
}

export default async function AdminOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  if (!(await isAdmin())) redirect("/admin/login");

  const { id } = await params;
  const order = await getOrder(id);
  if (!order) notFound();

  const pkg = getPackage(order.package_id);
  const shortId = order.id.slice(0, 8).toUpperCase();
  const nextStatuses = NEXT_STATUSES[order.status];
  const contactHref = waContactHref(order.client_contact);
  const whatsAppUpdate = await buildUpdateCard(order, pkg?.name);
  const deadline = deadlineMarker(order, jakartaDate(new Date()));

  // Pesanan baru menyimpan jumlah halaman/slide sebagai angka; pesanan lama
  // hanya punya teks bebas "Panjang tulisan".
  const pageUnit = pkg?.pageUnit ?? "halaman";
  const quantity =
    order.pricing?.pages != null
      ? { label: `Jumlah ${pageUnit}`, value: `${order.pricing.pages} ${pageUnit}` }
      : { label: "Panjang tulisan", value: order.length || "-" };

  return (
    <div className="min-h-screen bg-slate-50">
      <AdminHeader />

      <main className="mx-auto max-w-6xl px-5 py-8">
        <Link
          href="/admin"
          className={`inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-slate-500 transition hover:text-slate-900 active:opacity-60 motion-reduce:transition-none ${focusRing}`}
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke dashboard
        </Link>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Pesanan #{shortId}
          </h1>
          <StatusBadge status={order.status} />
          {deadline ? <DeadlineBadge marker={deadline} /> : null}
          <PricingFlags pricing={order.pricing} />
        </div>
        <p className="mt-1 text-sm text-slate-600">{order.title}</p>

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1fr_340px]">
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
                  <dt className="text-xs font-medium text-slate-500">Harga</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                    {formatRupiah(order.price)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">
                    Tenggat
                  </dt>
                  <dd className="mt-0.5 text-sm text-slate-900">
                    {formatDate(order.deadline)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">
                    Dibuat
                  </dt>
                  <dd className="mt-0.5 text-sm text-slate-900">
                    {formatDateTime(order.created_at)}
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
                    {contactHref ? (
                      <a
                        href={contactHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1 rounded-sm text-emerald-700 hover:underline active:opacity-60 ${focusRing}`}
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        {order.client_contact}
                      </a>
                    ) : (
                      <span className="text-rose-700">
                        {order.client_contact} (format tidak valid)
                      </span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">
                    {quantity.label}
                  </dt>
                  <dd className="mt-0.5 text-sm text-slate-900">
                    {quantity.value}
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

            <AdminOrderAttachments
              orderId={order.id}
              attachments={order.attachments}
            />

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-slate-500" />
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
                  Riwayat status
                </h2>
              </div>
              <ol className="mt-4 space-y-3">
                {[...order.history].reverse().map((event, index) => (
                  <li key={`${event.at}-${index}`} className="flex gap-3">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-slate-300" />
                    <div>
                      <p className="text-sm font-medium text-slate-800">
                        {event.note ?? STATUS_META[event.status].label}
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

          <aside className="space-y-6 lg:sticky lg:top-6">
            {whatsAppUpdate.kind !== "hidden" ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center gap-2">
                  <MessageCircle className="h-4 w-4 text-emerald-700" />
                  <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
                    Update WhatsApp
                  </h2>
                </div>

                {whatsAppUpdate.kind === "ready" ? (
                  <>
                    <p className="mt-2 text-xs leading-relaxed text-slate-500">
                      Membuka WhatsApp dengan pesan yang sudah terisi sesuai
                      status saat ini. Pesan tidak terkirim otomatis; tekan
                      Kirim di WhatsApp.
                    </p>
                    <a
                      href={whatsAppUpdate.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.98] motion-reduce:transform-none ${focusRing}`}
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden="true" />
                      Kirim update via WA
                    </a>
                  </>
                ) : (
                  <p
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-3 text-xs leading-relaxed text-rose-800 ring-1 ring-inset ring-rose-200"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    {whatsAppUpdate.kind === "invalid-contact"
                      ? "Nomor WhatsApp client tidak valid, jadi tombol update WhatsApp tidak ditampilkan."
                      : whatsAppUpdate.kind === "missing-tracking-code"
                        ? "Pesanan ini belum punya kode pelacakan, jadi tombol update WhatsApp tidak ditampilkan."
                        : "Alamat situs tidak terbaca, jadi tombol update WhatsApp tidak ditampilkan. Muat ulang halaman ini."}
                  </p>
                )}
              </section>
            ) : null}

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
                Aksi status
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                {STATUS_META[order.status].description}
              </p>

              <div className="mt-4 space-y-2">
                {nextStatuses.length === 0 ? (
                  <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                    Tidak ada aksi lanjutan untuk status ini.
                  </p>
                ) : (
                  nextStatuses.map((status, index) => (
                    <form key={status} action={setStatusAction}>
                      <input type="hidden" name="id" value={order.id} />
                      <input type="hidden" name="status" value={status} />
                      <SubmitButton
                        pendingLabel="Memproses..."
                        className={`w-full rounded-xl px-4 py-2.5 text-sm font-semibold ${
                          status === "dibatalkan"
                            ? "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                            : index === 0
                              ? "bg-slate-900 text-white hover:bg-slate-800"
                              : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {ACTION_LABEL[status]}
                      </SubmitButton>
                    </form>
                  ))
                )}
              </div>

              {order.status === "setengah_jadi" ? (
                <div className="mt-4 rounded-xl bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900 ring-1 ring-inset ring-amber-200">
                  Draf setengah sudah dikirim. Konfirmasi pembayaran setelah
                  bukti transfer diterima.
                </div>
              ) : null}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
                Kuota revisi
              </h2>
              <p className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">
                {order.revisions_used}
                <span className="text-base font-semibold text-slate-400">
                  {" "}
                  / {order.revisions_quota}
                </span>
              </p>
              <p className="text-xs text-slate-500">revisi terpakai</p>

              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-amber-400"
                  style={{
                    width: `${Math.min(
                      100,
                      (order.revisions_used / Math.max(1, order.revisions_quota)) *
                        100,
                    )}%`,
                  }}
                />
              </div>

              <div className="mt-4 space-y-2">
                <form action={addRevisionAction}>
                  <input type="hidden" name="id" value={order.id} />
                  <SubmitButton
                    pendingLabel="Menambah..."
                    icon={<Plus className="h-4 w-4" aria-hidden="true" />}
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Tambah 1 kuota ({formatRupiah(REVISION_ADDON_PRICE)})
                  </SubmitButton>
                </form>
                <form action={consumeRevisionAction}>
                  <input type="hidden" name="id" value={order.id} />
                  <SubmitButton
                    pendingLabel="Mencatat..."
                    icon={<Minus className="h-4 w-4" aria-hidden="true" />}
                    disabled={order.revisions_used >= order.revisions_quota}
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Catat 1 revisi terpakai
                  </SubmitButton>
                </form>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-slate-500" />
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
                  Rincian harga
                </h2>
              </div>
              <div className="mt-3">
                <PriceBreakdown
                  pricing={order.pricing}
                  total={order.price}
                  pageUnit={pageUnit}
                />
              </div>
              {!order.pricing ? (
                <p className="mt-2 text-xs leading-relaxed text-slate-500">
                  Rincian tidak tersedia untuk pesanan lama; nominal di atas
                  adalah harga yang tersimpan saat pesanan dibuat.
                </p>
              ) : null}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-slate-500" />
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
                  Pembayaran
                </h2>
              </div>
              {order.payment_confirmed_at ? (
                <div className="mt-3 flex items-start gap-2 rounded-xl bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800 ring-1 ring-inset ring-emerald-200">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>
                    Dikonfirmasi pada{" "}
                    {formatDateTime(order.payment_confirmed_at)}.
                  </p>
                </div>
              ) : (
                <p className="mt-3 rounded-xl bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-500">
                  Pembayaran belum dikonfirmasi. Konfirmasi lewat aksi status
                  setelah bukti transfer diterima.
                </p>
              )}
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
