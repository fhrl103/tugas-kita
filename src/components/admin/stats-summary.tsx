import type { ReactNode } from "react";
import {
  CalendarClock,
  Flame,
  Files,
  Hourglass,
  Timer,
  Wallet,
} from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import type { AdminStats } from "@/lib/admin-insights";
import { formatRupiah } from "@/lib/packages";

function formatDays(value: number | null): string {
  if (value === null) return "Belum ada data";
  if (value === 0) return "Hari yang sama";
  if (value < 1) return "Kurang dari 1 hari";
  const formatted = value.toLocaleString("id-ID", {
    maximumFractionDigits: 1,
  });
  return `${formatted} hari`;
}

function formatRangeLabel(stats: AdminStats): string {
  if (!stats.range) return "seluruh data yang tersimpan";
  const formatter = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const start = formatter.format(new Date(`${stats.range.start}T00:00:00Z`));
  const end = formatter.format(new Date(`${stats.range.end}T00:00:00Z`));
  return `${start}–${end} (WIB)`;
}

function StatCard({
  testId,
  icon,
  label,
  value,
  hint,
}: {
  testId: string;
  icon: ReactNode;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <article
      data-testid={testId}
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
        {icon}
        {label}
      </p>
      <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">{hint}</p>
    </article>
  );
}

const CARD_ICON = "h-3.5 w-3.5 shrink-0 text-slate-400";

export function StatsSummary({ stats }: { stats: AdminStats }) {
  const { revenue, completion, unpaidHalf, dataQuality } = stats;

  const notes: string[] = [
    `Angka dihitung dari ${stats.ordersInPeriod} pesanan yang dibuat pada ${formatRangeLabel(
      stats,
    )}.`,
  ];

  if (revenue.orders === 0) {
    notes.push(
      "Belum ada pesanan dibayar atau selesai pada periode ini, jadi pendapatan masih Rp 0.",
    );
  }
  if (dataQuality.missingPricing > 0) {
    notes.push(
      `${dataQuality.missingPricing} pesanan lama tanpa rincian harga tidak dihitung dalam angka kilat dan biaya halaman.`,
    );
  }
  if (completion.skipped > 0) {
    notes.push(
      `${completion.skipped} pesanan selesai belum punya riwayat waktu selesai, jadi dilewati dari rata-rata durasi.`,
    );
  }
  if (dataQuality.invalidCreatedAt > 0) {
    notes.push(
      `${dataQuality.invalidCreatedAt} pesanan dengan tanggal dibuat tidak valid dilewati sepenuhnya.`,
    );
  }

  return (
    <section aria-labelledby="stats-heading" className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="stats-heading"
          className="text-sm font-bold uppercase tracking-wide text-slate-500"
        >
          Ringkasan periode
        </h2>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          testId="stat-revenue"
          icon={<Wallet className={CARD_ICON} aria-hidden="true" />}
          label="Pendapatan"
          value={formatRupiah(revenue.total)}
          hint={`${revenue.orders} pesanan dibayar/selesai`}
        />
        <StatCard
          testId="stat-orders"
          icon={<Files className={CARD_ICON} aria-hidden="true" />}
          label="Pesanan masuk"
          value={String(stats.ordersInPeriod)}
          hint="Dibuat pada periode ini"
        />
        <StatCard
          testId="stat-rush"
          icon={<Flame className={CARD_ICON} aria-hidden="true" />}
          label="Pesanan kilat"
          value={String(stats.rushOrders)}
          hint="Tenggat ≤ 1 hari saat dipesan"
        />
        <StatCard
          testId="stat-page-fee"
          icon={<Hourglass className={CARD_ICON} aria-hidden="true" />}
          label="Biaya halaman tambahan"
          value={String(stats.pageSurchargeOrders)}
          hint="Pesanan yang dikenai tambahan biaya halaman"
        />
        <StatCard
          testId="stat-completion"
          icon={<Timer className={CARD_ICON} aria-hidden="true" />}
          label="Rata-rata pengerjaan"
          value={formatDays(completion.averageDays)}
          hint={`Dari ${completion.samples} pesanan selesai`}
        />
        <StatCard
          testId="stat-unpaid"
          icon={<CalendarClock className={CARD_ICON} aria-hidden="true" />}
          label="Tertahan di setengah jadi"
          value={String(unpaidHalf.count)}
          hint={
            unpaidHalf.count === 0
              ? "Tidak ada pesanan yang menunggu pembayaran"
              : `${formatRupiah(unpaidHalf.totalValue)} · terlama ${
                  unpaidHalf.oldestDays ?? 0
                } hari`
          }
        />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <h3 className="border-b border-slate-100 px-5 py-3 text-xs font-bold uppercase tracking-wide text-slate-500">
            Pendapatan per paket
          </h3>
          <table
            data-testid="revenue-by-package"
            className="min-w-full divide-y divide-slate-100 text-sm"
          >
            <caption className="sr-only">
              Pendapatan per paket dari pesanan yang sudah dibayar atau selesai
            </caption>
            <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th
                  scope="col"
                  className="whitespace-nowrap px-3 py-2 sm:px-5 font-semibold"
                >
                  Paket
                </th>
                <th scope="col" className="px-3 py-2 sm:px-5 text-right font-semibold">
                  Pesanan
                </th>
                <th
                  scope="col"
                  className="whitespace-nowrap px-3 py-2 sm:px-5 text-right font-semibold"
                >
                  Pendapatan
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {revenue.byPackage.map((entry) => (
                <tr key={entry.package_id}>
                  <th
                    scope="row"
                    className="whitespace-nowrap px-3 py-2 sm:px-5 text-left font-medium text-slate-700"
                  >
                    {entry.name}
                  </th>
                  <td className="px-3 py-2 sm:px-5 text-right text-slate-600">
                    {entry.orders}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 sm:px-5 text-right font-semibold text-slate-900">
                    {formatRupiah(entry.revenue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <h3 className="border-b border-slate-100 px-5 py-3 text-xs font-bold uppercase tracking-wide text-slate-500">
            Jumlah pesanan per status
          </h3>
          <table
            data-testid="status-counts"
            className="min-w-full divide-y divide-slate-100 text-sm"
          >
            <caption className="sr-only">
              Jumlah pesanan pada periode ini menurut status
            </caption>
            <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="px-3 py-2 sm:px-5 font-semibold">
                  Status
                </th>
                <th scope="col" className="px-3 py-2 sm:px-5 text-right font-semibold">
                  Jumlah
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stats.statusCounts.map((entry) => (
                <tr key={entry.status}>
                  <th scope="row" className="px-3 py-2 sm:px-5 text-left font-medium">
                    <StatusBadge status={entry.status} />
                  </th>
                  <td className="px-3 py-2 sm:px-5 text-right font-semibold text-slate-900">
                    {entry.count}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ul
        data-testid="stats-notes"
        className="mt-3 space-y-1 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-xs leading-relaxed text-slate-500"
      >
        {notes.map((note) => (
          <li key={note} className="flex gap-1.5">
            <span aria-hidden="true">·</span>
            <span>{note}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
