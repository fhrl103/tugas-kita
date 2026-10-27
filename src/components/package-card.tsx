import { ArrowRight, Check } from "lucide-react";
import { ActionLink } from "@/components/ui/action-link";
import { activePromo, formatRupiah, type ServicePackage } from "@/lib/packages";
import { packagePricingNotes } from "@/lib/pricing";

export function PackageCard({ pkg }: { pkg: ServicePackage }) {
  const promo = activePromo(pkg);

  return (
    <div
      className={`group relative flex h-full flex-col rounded-2xl border bg-white p-6 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${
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

      <div className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-3xl font-extrabold tracking-tight text-slate-900">
          {formatRupiah(pkg.price)}
        </span>
        {promo ? (
          <span className="text-base font-medium text-slate-400 line-through">
            {formatRupiah(promo.compareAtPrice)}
          </span>
        ) : null}
      </div>
      {promo ? (
        <p className="mt-1.5 inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
          {promo.label}
        </p>
      ) : null}
      <p className="mt-1 text-xs font-medium text-slate-500">
        Termasuk {pkg.revisions}× revisi
      </p>

      <ul className="mt-3 space-y-1 text-[11px] leading-relaxed text-slate-500">
        {packagePricingNotes(pkg).map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>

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

      <div className="mt-auto pt-6">
        <ActionLink
          href={`/pesan?paket=${pkg.id}`}
          aria-label={`Pilih paket ${pkg.name}`}
          pendingLabel="Membuka..."
          icon={
            <ArrowRight
              className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
              aria-hidden="true"
            />
          }
          className={`w-full rounded-xl px-4 py-2.5 text-sm font-semibold ${
            pkg.highlight
              ? "bg-slate-900 text-white hover:bg-slate-800"
              : "border border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50"
          }`}
        >
          Pilih paket
        </ActionLink>
      </div>
    </div>
  );
}
