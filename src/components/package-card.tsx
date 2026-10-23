import Link from "next/link";
import { Check } from "lucide-react";
import { formatRupiah, type ServicePackage } from "@/lib/packages";

export function PackageCard({ pkg }: { pkg: ServicePackage }) {
  return (
    <div
      className={`relative flex h-full flex-col rounded-2xl border bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
        pkg.highlight
          ? "border-amber-300 ring-2 ring-amber-200/70"
          : "border-slate-200"
      }`}
    >
      {pkg.badge ? (
        <span className="absolute -top-3 left-6 rounded-full bg-amber-300 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-slate-900">
          {pkg.badge}
        </span>
      ) : null}

      <h3 className="text-lg font-bold text-slate-900">{pkg.name}</h3>
      <p className="mt-1 text-sm text-slate-500">{pkg.tagline}</p>

      <div className="mt-4 flex items-baseline gap-1.5">
        <span className="text-3xl font-extrabold tracking-tight text-slate-900">
          {formatRupiah(pkg.price)}
        </span>
      </div>
      <p className="mt-1 text-xs font-medium text-slate-500">
        Termasuk {pkg.revisions}× revisi
      </p>

      <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
        <span className="font-semibold text-slate-700">Cocok untuk:</span>{" "}
        {pkg.forWhom}
      </p>

      <ul className="mt-5 space-y-2.5 text-sm text-slate-600">
        {pkg.features.map((feature) => (
          <li key={feature} className="flex gap-2">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      <Link
        href={`/pesan?paket=${pkg.id}`}
        className={`mt-auto block pt-6 text-center text-sm font-semibold`}
      >
        <span
          className={`block rounded-xl px-4 py-2.5 transition ${
            pkg.highlight
              ? "bg-slate-900 text-white hover:bg-slate-800"
              : "border border-slate-300 text-slate-800 hover:border-slate-400 hover:bg-slate-50"
          }`}
        >
          Pilih paket
        </span>
      </Link>
    </div>
  );
}
