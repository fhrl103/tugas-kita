"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Search } from "lucide-react";
import { trackOrderAction, type TrackingState } from "@/actions/tracking";
import { PaymentSection } from "@/components/payment-section";
import { PriceBreakdown, PricingFlags } from "@/components/price-breakdown";
import { StatusBadge } from "@/components/status-badge";
import { STATUS_META } from "@/lib/status";

const inputClass =
  "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm uppercase text-slate-900 shadow-sm outline-none transition placeholder:normal-case placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10";

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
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

export function TrackingForm() {
  const [state, formAction, pending] = useActionState(trackOrderAction, {
    error: undefined,
  } as TrackingState);

  const order = state?.order;

  return (
    <div className="space-y-6">
      <form action={formAction} aria-busy={pending} className="space-y-4">
        {state?.error ? (
          <div
            role="alert"
            className="tk-fade-in flex items-start gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-inset ring-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{state.error}</p>
          </div>
        ) : null}

        <div>
          <label
            htmlFor="code"
            className="block text-sm font-semibold text-slate-800"
          >
            Kode pesanan
          </label>
          <input
            id="code"
            name="code"
            type="text"
            required
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="TK-XXXXXX"
            maxLength={12}
            className={inputClass}
          />
        </div>

        <div>
          <label
            htmlFor="phone_last4"
            className="block text-sm font-semibold text-slate-800"
          >
            4 digit terakhir nomor WhatsApp
          </label>
          <input
            id="phone_last4"
            name="phone_last4"
            type="text"
            inputMode="numeric"
            required
            autoComplete="off"
            pattern="[0-9]{4}"
            maxLength={4}
            placeholder="1234"
            className={`${inputClass} tracking-[0.3em] normal-case`}
          />
        </div>

        <button
          type="submit"
          disabled={pending}
          aria-busy={pending}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition duration-150 hover:bg-slate-800 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100 motion-reduce:transition-none motion-reduce:active:scale-100"
        >
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
          ) : (
            <Search className="h-4 w-4" />
          )}
          {pending ? "Mencari..." : "Lacak pesanan"}
        </button>
      </form>

      {order ? (
        <section className="space-y-4 border-t border-slate-100 pt-6">
          <div className="flex flex-wrap items-center gap-3">
            <p className="font-mono text-sm font-bold text-slate-900">
              {order.trackingCode}
            </p>
            <StatusBadge status={order.status} />
            <PricingFlags pricing={order.pricing} size="xs" />
          </div>
          <p className="text-sm font-semibold text-slate-900">{order.title}</p>
          <p className="text-xs text-slate-500">
            {order.packageName} · tenggat {formatDate(order.deadline)}
          </p>
          <div className="rounded-xl bg-slate-50 px-3.5 py-3">
            <PriceBreakdown
              pricing={order.pricing}
              total={order.price}
              pageUnit={order.pageUnit}
              compact
            />
          </div>
          <p className="rounded-xl bg-slate-50 px-3.5 py-3 text-sm text-slate-700">
            {STATUS_META[order.status].description}
          </p>
          <p className="text-xs text-slate-500">
            Kuota revisi: {order.revisionsUsed} / {order.revisionsQuota} terpakai
          </p>

          <ol className="space-y-3">
            {order.history.map((event, index) => (
              <li key={`${event.at}-${index}`} className="flex gap-3">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <p className="text-sm font-medium text-slate-800">
                    {STATUS_META[event.status].short}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatDateTime(event.at)}
                  </p>
                </div>
              </li>
            ))}
          </ol>

          <PaymentSection view={order.payment} />
        </section>
      ) : null}
    </div>
  );
}
