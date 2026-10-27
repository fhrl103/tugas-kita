import { formatRupiah } from "@/lib/packages";
import { pricingRows } from "@/lib/pricing";
import type { OrderPricing } from "@/lib/types";

/**
 * Rincian harga yang dipakai di form (saat menghitung), halaman status,
 * halaman lacak, dan admin. Sumber angkanya selalu OrderPricing yang
 * tersimpan bersama pesanan, jadi semua tempat menampilkan angka yang sama.
 */
export function PriceBreakdown({
  pricing,
  total,
  pageUnit = "halaman",
  compact = false,
}: {
  pricing: OrderPricing | null;
  total: number;
  pageUnit?: string;
  compact?: boolean;
}) {
  // Pesanan lama tidak punya rincian: tampilkan nominal tersimpan saja supaya
  // harganya tidak berubah setelah aturan harga diperbarui.
  if (!pricing) {
    return (
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm text-slate-600">Total</span>
        <span
          className={`font-extrabold tracking-tight text-slate-900 ${
            compact ? "text-lg" : "text-2xl"
          }`}
        >
          {formatRupiah(total)}
        </span>
      </div>
    );
  }

  const rows = pricingRows(pricing);
  const onlyBase = rows.length === 1;

  return (
    <div>
      <dl className="space-y-2 text-sm">
        {rows.map((row) => (
          <div
            key={row.key}
            className="flex items-baseline justify-between gap-3"
          >
            <dt className="text-slate-600">{row.label}</dt>
            <dd className="font-medium tabular-nums text-slate-900">
              {formatRupiah(row.amount)}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 flex items-baseline justify-between border-t border-slate-100 pt-3">
        <span className="text-sm font-semibold text-slate-800">Total</span>
        <span
          className={`font-extrabold tracking-tight text-slate-900 ${
            compact ? "text-lg" : "text-2xl"
          }`}
        >
          {formatRupiah(pricing.total)}
        </span>
      </div>

      {onlyBase ? (
        <p className="mt-2 text-xs text-slate-500">
          Tanpa biaya tambahan.
        </p>
      ) : null}

      {pricing.pages !== null ? (
        <p className="mt-1 text-xs text-slate-500">
          Jumlah {pageUnit}: {pricing.pages}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Penanda visual untuk admin: pesanan kilat dan pesanan yang punya biaya
 * halaman. Tidak dirender untuk pesanan lama tanpa rincian harga.
 */
export function PricingFlags({
  pricing,
  size = "sm",
}: {
  pricing: OrderPricing | null;
  size?: "sm" | "xs";
}) {
  if (!pricing) return null;

  const flags: { key: string; label: string; tone: string }[] = [];
  if (pricing.rush) {
    flags.push({
      key: "rush",
      label: "Kilat",
      tone: "bg-amber-50 text-amber-800 ring-amber-200",
    });
  }
  if (pricing.page_surcharge > 0) {
    flags.push({
      key: "pages",
      label: `Biaya halaman +${formatRupiah(pricing.page_surcharge)}`,
      tone: "bg-sky-50 text-sky-800 ring-sky-200",
    });
  }
  if (flags.length === 0) return null;

  const padding = size === "xs" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs";

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {flags.map((flag) => (
        <span
          key={flag.key}
          className={`inline-flex items-center rounded-full font-semibold ring-1 ring-inset ${padding} ${flag.tone}`}
        >
          {flag.label}
        </span>
      ))}
    </span>
  );
}
