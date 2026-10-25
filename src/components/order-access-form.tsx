"use client";

import { useActionState } from "react";
import { AlertCircle, Loader2, LockKeyhole } from "lucide-react";
import {
  verifyOrderAccessAction,
  type OrderAccessState,
} from "@/actions/order-access";

const inputClass =
  "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm uppercase text-slate-900 shadow-sm outline-none transition placeholder:normal-case placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10";

export function OrderAccessForm({ orderId }: { orderId: string }) {
  const [state, formAction, pending] = useActionState(
    verifyOrderAccessAction,
    { error: undefined } as OrderAccessState,
  );

  return (
    <form action={formAction} aria-busy={pending} className="space-y-4">
      <input type="hidden" name="order_id" value={orderId} />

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
          <LockKeyhole className="h-4 w-4" />
        )}
        {pending ? "Memeriksa..." : "Buka pesanan"}
      </button>
    </form>
  );
}
