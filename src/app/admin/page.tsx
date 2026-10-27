import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ArrowUpRight, Inbox, ShieldCheck } from "lucide-react";
import { AdminHeader } from "@/components/admin/admin-header";
import { DeadlineBadge } from "@/components/admin/deadline-badge";
import { StatsSummary } from "@/components/admin/stats-summary";
import { PricingFlags } from "@/components/price-breakdown";
import { StatusBadge } from "@/components/status-badge";
import { ActionLink } from "@/components/ui/action-link";
import { focusRing, pressable } from "@/components/ui/styles";
import {
  ORDER_SORTS,
  STATS_PERIODS,
  computeAdminStats,
  deadlineMarker,
  filterRushOrders,
  parseOrderSort,
  parseStatsPeriod,
  rushOrderCount,
  sortOrders,
  type DeadlineMarker,
  type OrderSort,
  type StatsPeriod,
} from "@/lib/admin-insights";
import { isAdmin } from "@/lib/auth";
import { listAuthEvents } from "@/lib/audit";
import { jakartaDate } from "@/lib/dates";
import { getTotpStatus } from "@/lib/totp";
import { isUsingSupabase, listOrders } from "@/lib/db";
import { formatRupiah, getPackage } from "@/lib/packages";
import { STATUS_META, STATUS_ORDER } from "@/lib/status";
import type { Order, OrderStatus } from "@/lib/types";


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

/**
 * Daftar pesanan versi ponsel: kartu ringkas supaya admin tidak perlu
 * menggeser tabel ke samping untuk melihat tenggat dan total.
 */
function MobileOrderCard({
  order,
  marker,
}: {
  order: Order;
  marker: DeadlineMarker | null;
}) {
  const shortId = order.id.slice(0, 8).toUpperCase();

  return (
    <li className="px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-slate-900">#{shortId}</span>
        <StatusBadge status={order.status} />
      </div>
      <p className="mt-0.5 truncate text-sm text-slate-700">{order.title}</p>
      <p className="mt-1 truncate text-xs text-slate-500">
        {getPackage(order.package_id)?.name ?? order.package_id} ·{" "}
        {order.client_name || "Tanpa nama"} · {order.client_contact}
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
          <span>{formatDate(order.deadline)}</span>
          {marker ? <DeadlineBadge marker={marker} /> : null}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-900">
            {formatRupiah(order.price)}
          </span>
          <ActionLink
            href={`/admin/orders/${order.id}`}
            aria-label={`Kelola pesanan ${shortId}`}
            pendingLabel="Membuka..."
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Kelola
          </ActionLink>
        </div>
      </div>
    </li>
  );
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    sort?: string;
    kilat?: string;
    periode?: string;
  }>;
}) {
  await connection();
  if (!(await isAdmin())) redirect("/admin/login");

  const { status, sort: sortParam, kilat, periode: periodeParam } =
    await searchParams;
  const orders = await listOrders();
  const authEvents = await listAuthEvents(8);
  const totpStatus = getTotpStatus();

  const now = new Date();
  const today = jakartaDate(now);

  const filter =
    status && status in STATUS_META ? (status as OrderStatus) : null;
  const sort = parseOrderSort(sortParam);
  const kilatOnly = kilat === "1";
  const periode = parseStatsPeriod(periodeParam);

  const stats = computeAdminStats(orders, { period: periode, now });

  const filtered = filter
    ? orders.filter((order) => order.status === filter)
    : orders;
  const visible = sortOrders(kilatOnly ? filterRushOrders(filtered) : filtered, sort);
  const rushTotal = rushOrderCount(orders);

  const counts = orders.reduce<Record<string, number>>((acc, order) => {
    acc[order.status] = (acc[order.status] ?? 0) + 1;
    return acc;
  }, {});

  // Semua tautan filter/sortir/period dirakit ulang dari keadaan yang sama
  // supaya memilih satu filter tidak menghapus pilihan yang lain.
  const listState: {
    status: OrderStatus | null;
    sort: OrderSort;
    kilat: boolean;
    periode: StatsPeriod;
  } = { status: filter, sort, kilat: kilatOnly, periode };

  function adminHref(next: Partial<typeof listState>): string {
    const state = { ...listState, ...next };
    const params = new URLSearchParams();
    if (state.status) params.set("status", state.status);
    if (state.sort !== "terbaru") params.set("sort", state.sort);
    if (state.kilat) params.set("kilat", "1");
    if (state.periode !== "bulan") params.set("periode", state.periode);
    const query = params.toString();
    return query ? `/admin?${query}` : "/admin";
  }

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

        <div
          role="group"
          aria-label="Periode statistik"
          className="mt-6 flex flex-wrap items-center gap-2"
        >
          <span className="text-xs font-semibold text-slate-500">Periode</span>
          {STATS_PERIODS.map((option) => (
            <Link
              key={option.id}
              href={adminHref({ periode: option.id })}
              aria-current={periode === option.id ? "true" : undefined}
              title={option.description}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${pressable} ${focusRing} ${
                periode === option.id
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
              }`}
            >
              {option.label}
            </Link>
          ))}
        </div>

        <StatsSummary stats={stats} />

        <div
          role="group"
          aria-label="Urutkan pesanan"
          className="mt-8 flex flex-wrap items-center gap-2"
        >
          <span className="text-xs font-semibold text-slate-500">Urutkan</span>
          {ORDER_SORTS.map((option) => (
            <Link
              key={option.id}
              href={adminHref({ sort: option.id })}
              aria-current={sort === option.id ? "true" : undefined}
              title={option.hint}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${pressable} ${focusRing} ${
                sort === option.id
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
              }`}
            >
              {option.label}
            </Link>
          ))}
        </div>

        <div
          role="group"
          aria-label="Saring pesanan"
          className="mt-2 flex flex-wrap items-center gap-2"
        >
          <span className="text-xs font-semibold text-slate-500">Status</span>
          <Link
            href={adminHref({ status: null })}
            aria-current={filter === null ? "true" : undefined}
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
              href={adminHref({ status: value })}
              aria-current={filter === value ? "true" : undefined}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${pressable} ${focusRing} ${
                filter === value
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
              }`}
            >
              {STATUS_META[value].short} ({counts[value] ?? 0})
            </Link>
          ))}
          <Link
            href={adminHref({ kilat: !kilatOnly })}
            aria-current={kilatOnly ? "true" : undefined}
            aria-pressed={kilatOnly}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${pressable} ${focusRing} ${
              kilatOnly
                ? "bg-amber-500 text-white"
                : "bg-white text-amber-700 ring-1 ring-amber-200 hover:bg-amber-50"
            }`}
          >
            Kilat ({rushTotal})
          </Link>
        </div>

        {kilatOnly && orders.some((order) => !order.pricing) ? (
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            Pesanan lama tanpa rincian harga tidak bisa dikenali sebagai kilat,
            jadi tidak muncul di filter ini.
          </p>
        ) : null}

        <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {visible.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <Inbox className="h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-700">
                Belum ada pesanan
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {kilatOnly || filter
                  ? "Tidak ada pesanan yang cocok dengan filter ini."
                  : "Pesanan baru akan muncul di sini setelah client mengisi form."}
              </p>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-slate-100 md:hidden">
                {visible.map((order) => (
                  <MobileOrderCard
                    key={order.id}
                    order={order}
                    marker={deadlineMarker(order, today)}
                  />
                ))}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <table
                  data-testid="orders-table"
                  className="min-w-full divide-y divide-slate-100 text-sm"
                >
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
                    {visible.map((order) => {
                      const marker = deadlineMarker(order, today);
                      return (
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
                            <span className="block">{formatDate(order.deadline)}</span>
                            {marker ? (
                              <span className="mt-1 block">
                                <DeadlineBadge marker={marker} />
                              </span>
                            ) : null}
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
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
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
