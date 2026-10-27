import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ArrowUpRight, Inbox, ShieldCheck } from "lucide-react";
import { AdminHeader } from "@/components/admin/admin-header";
import { PricingFlags } from "@/components/price-breakdown";
import { StatusBadge } from "@/components/status-badge";
import { ActionLink } from "@/components/ui/action-link";
import { focusRing, pressable } from "@/components/ui/styles";
import { isAdmin } from "@/lib/auth";
import { listAuthEvents } from "@/lib/audit";
import { getTotpStatus } from "@/lib/totp";
import { isUsingSupabase, listOrders } from "@/lib/db";
import { formatRupiah, getPackage } from "@/lib/packages";
import { STATUS_META, STATUS_ORDER } from "@/lib/status";
import type { OrderStatus } from "@/lib/types";


export const metadata: Metadata = {
  title: "Dashboard admin",
};

function formatDate(value: string): string {
  if (!value) return "-";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const AUTH_EVENT_META: Record<string, { label: string; tone: string }> = {
  login_success: {
    label: "Login berhasil",
    tone: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  },
  login_failed: {
    label: "Login gagal",
    tone: "bg-amber-50 text-amber-700 ring-amber-200",
  },
  login_blocked: {
    label: "Login diblokir",
    tone: "bg-rose-50 text-rose-700 ring-rose-200",
  },
  order_blocked: {
    label: "Pesanan diblokir",
    tone: "bg-rose-50 text-rose-700 ring-rose-200",
  },
  attachment_blocked: {
    label: "Unggah lampiran diblokir",
    tone: "bg-rose-50 text-rose-700 ring-rose-200",
  },
  tracking_failed: {
    label: "Lacak gagal",
    tone: "bg-amber-50 text-amber-700 ring-amber-200",
  },
  tracking_blocked: {
    label: "Lacak diblokir",
    tone: "bg-rose-50 text-rose-700 ring-rose-200",
  },
};

export const instant = false;

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await connection();
  if (!(await isAdmin())) redirect("/admin/login");

  const { status } = await searchParams;
  const orders = await listOrders();
  const authEvents = await listAuthEvents(8);
  const totpStatus = getTotpStatus();

  const filter =
    status && status in STATUS_META ? (status as OrderStatus) : null;
  const filtered = filter
    ? orders.filter((order) => order.status === filter)
    : orders;

  const counts = orders.reduce<Record<string, number>>((acc, order) => {
    acc[order.status] = (acc[order.status] ?? 0) + 1;
    return acc;
  }, {});

  const stats = [
    { label: "Total pesanan", value: orders.length },
    {
      label: "Sedang berjalan",
      value: orders.filter((order) =>
        ["baru", "diproses", "setengah_jadi", "revisi"].includes(order.status),
      ).length,
    },
    {
      label: "Menunggu pembayaran",
      value: orders.filter((order) => order.status === "setengah_jadi").length,
    },
    {
      label: "Selesai",
      value: orders.filter((order) => order.status === "selesai").length,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <AdminHeader />

      <main className="mx-auto max-w-6xl px-5 py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Kelola pesanan, status pengerjaan, dan kuota revisi.
            </p>
          </div>
          <ActionLink
            href="/"
            pendingLabel="Membuka..."
            icon={
              <ArrowUpRight
                className="order-last h-4 w-4"
                aria-hidden="true"
              />
            }
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Lihat situs
          </ActionLink>
        </div>

        {!isUsingSupabase() ? (
          <div className="mt-5 rounded-xl bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900 ring-1 ring-inset ring-amber-200">
            <strong className="font-semibold">Mode penyimpanan lokal.</strong>{" "}
            Data disimpan di <code className="font-mono">.data/orders.json</code>{" "}
            selama kredensial Supabase belum diisi. Isi{" "}
            <code className="font-mono">SUPABASE_URL</code> dan{" "}
            <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> di{" "}
            <code className="font-mono">.env.local</code> untuk beralih ke
            Supabase.
          </div>
        ) : null}

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <p className="text-xs font-medium text-slate-500">{stat.label}</p>
              <p className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          <Link
            href="/admin"
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${pressable} ${focusRing} ${
              filter === null
                ? "bg-slate-900 text-white"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
            }`}
          >
            Semua ({orders.length})
          </Link>
          {STATUS_ORDER.map((value) => (
            <Link
              key={value}
              href={`/admin?status=${value}`}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${pressable} ${focusRing} ${
                filter === value
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
              }`}
            >
              {STATUS_META[value].short} ({counts[value] ?? 0})
            </Link>
          ))}
        </div>

        <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <Inbox className="h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-700">
                Belum ada pesanan
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Pesanan baru akan muncul di sini setelah client mengisi form.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Pesanan</th>
                    <th className="px-4 py-3 font-semibold">Paket</th>
                    <th className="px-4 py-3 font-semibold">Client</th>
                    <th className="px-4 py-3 font-semibold">Tenggat</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 text-right font-semibold">
                      Total
                    </th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((order) => (
                    <tr key={order.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          #{order.id.slice(0, 8).toUpperCase()}
                        </p>
                        <p className="mt-0.5 max-w-[240px] truncate text-xs text-slate-500">
                          {order.title}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {getPackage(order.package_id)?.name ?? order.package_id}
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-slate-800">
                          {order.client_name || "-"}
                        </p>
                        <p className="text-xs text-slate-500">
                          {order.client_contact}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                        {formatDate(order.deadline)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={order.status} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <span className="font-semibold text-slate-900">
                          {formatRupiah(order.price)}
                        </span>
                        <span className="mt-1 block empty:hidden">
                          <PricingFlags pricing={order.pricing} size="xs" />
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <ActionLink
                          href={`/admin/orders/${order.id}`}
                          aria-label={`Kelola pesanan ${order.id.slice(0, 8).toUpperCase()}`}
                          pendingLabel="Membuka..."
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Kelola
                        </ActionLink>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Keamanan — aktivitas terakhir
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Percobaan login dan pembatasan otomatis (IP disamarkan).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
                  totpStatus === "enabled"
                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                    : totpStatus === "invalid"
                      ? "bg-rose-50 text-rose-700 ring-rose-200"
                      : "bg-amber-50 text-amber-700 ring-amber-200"
                }`}
              >
                {totpStatus === "enabled"
                  ? "2FA aktif"
                  : totpStatus === "invalid"
                    ? "2FA bermasalah"
                    : "2FA nonaktif"}
              </span>
              <ShieldCheck className="h-5 w-5 text-slate-300" />
            </div>
          </div>

          {authEvents.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500">
              Belum ada aktivitas keamanan yang tercatat.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {authEvents.map((event) => {
                const meta = AUTH_EVENT_META[event.event] ?? {
                  label: event.event,
                  tone: "bg-slate-100 text-slate-600 ring-slate-200",
                };
                return (
                  <li
                    key={event.id}
                    className="flex flex-wrap items-center gap-2 px-5 py-3 text-sm"
                  >
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${meta.tone}`}
                    >
                      {meta.label}
                    </span>
                    <span className="text-slate-600">{event.detail}</span>
                    <span className="ml-auto text-xs text-slate-400">
                      {formatDateTime(event.created_at)} · IP{" "}
                      {event.ip_hash.slice(0, 8)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
