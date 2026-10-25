import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  MessageCircle,
  Minus,
  Plus,
  Wallet,
} from "lucide-react";
import { AdminHeader } from "@/components/admin/admin-header";
import { StatusBadge } from "@/components/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { focusRing } from "@/components/ui/styles";
import {
  addRevisionAction,
  setStatusAction,
  consumeRevisionAction,
} from "@/actions/orders";
import { isAdmin } from "@/lib/auth";
import { getOrder } from "@/lib/db";
import { formatRupiah, getPackage } from "@/lib/packages";
import { NEXT_STATUSES, STATUS_META } from "@/lib/status";
import type { OrderStatus } from "@/lib/types";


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

function waHref(contact: string): string {
  const digits = contact.replace(/\D/g, "");
  const normalized = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}`;
}

export const instant = false;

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
                    <a
                      href={waHref(order.client_contact)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-1 rounded-sm text-emerald-700 hover:underline active:opacity-60 ${focusRing}`}
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      {order.client_contact}
                    </a>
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
                    Tambah 1 kuota (Rp10.000)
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
