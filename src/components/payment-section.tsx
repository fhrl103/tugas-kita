"use client";

import { useRef, useState } from "react";
import { Banknote, Check, Copy, MessageCircle } from "lucide-react";
import type { PaymentView } from "@/lib/payment";
import { focusRing } from "./ui/styles";

async function copyText(value: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = value;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}

function CopyAccountButton({ account }: { account: string }) {
  const [copied, setCopied] = useState(false);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleCopy() {
    void copyText(account).finally(() => {
      setCopied(true);
      if (timeout.current) clearTimeout(timeout.current);
      timeout.current = setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-live="polite"
      className={`inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition duration-150 hover:bg-slate-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none motion-reduce:active:scale-100 ${focusRing}`}
    >
      {copied ? (
        <>
          <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          <span className="text-emerald-700">Tersalin</span>
        </>
      ) : (
        <>
          <Copy className="h-4 w-4" aria-hidden="true" />
          Salin nomor rekening
        </>
      )}
    </button>
  );
}

export function PaymentSection({ view }: { view: PaymentView }) {
  if (view.kind === "hidden") return null;

  if (view.kind === "received") {
    return (
      <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
        <div className="flex items-center gap-2">
          <Banknote className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          <h2 className="text-sm font-bold uppercase tracking-wide text-emerald-800">
            Pembayaran
          </h2>
        </div>
        <div className="mt-3 rounded-xl bg-white px-3.5 py-3 text-sm leading-relaxed text-emerald-800 ring-1 ring-inset ring-emerald-200">
          Pembayaran sudah kami terima.
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
      <div className="flex items-center gap-2">
        <Banknote className="h-4 w-4 text-amber-700" aria-hidden="true" />
        <h2 className="text-sm font-bold uppercase tracking-wide text-amber-800">
          Pembayaran
        </h2>
      </div>

      {view.unavailableReason ? (
        <p className="mt-3 rounded-xl bg-white px-3.5 py-3 text-sm leading-relaxed text-amber-900 ring-1 ring-inset ring-amber-200">
          {view.unavailableReason}
        </p>
      ) : (
        <>
          <p className="mt-3 text-sm leading-relaxed text-amber-900">
            Draf setengah jadi sudah dikirim. Segera transfer sesuai nominal di
            bawah ini, lalu kirim bukti lewat WhatsApp.
          </p>

          <p className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900">
            {view.amountLabel}
          </p>

          {view.bankName && view.bankAccount && view.accountName ? (
            <>
              <dl className="mt-4 space-y-2 rounded-xl bg-white px-3.5 py-3 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-slate-500">Bank</dt>
                  <dd className="font-semibold text-slate-900">
                    {view.bankName}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-slate-500">Nomor rekening</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {view.bankAccount}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-slate-500">Atas nama</dt>
                  <dd className="font-semibold text-slate-900">
                    {view.accountName}
                  </dd>
                </div>
              </dl>

              <div className="mt-3">
                <CopyAccountButton account={view.bankAccount} />
              </div>
            </>
          ) : null}

          {view.proofHref ? (
            <a
              href={view.proofHref}
              target="_blank"
              rel="noopener noreferrer"
              className={`mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition duration-150 hover:bg-emerald-700 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${focusRing}`}
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              Kirim bukti bayar via WA
            </a>
          ) : null}
        </>
      )}
    </section>
  );
}