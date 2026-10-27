"use client";

import { useActionState, useMemo, useState, type FormEvent } from "react";
import { AlertCircle, Check, Info, Loader2, Send } from "lucide-react";
import { createOrderAction, type CreateOrderState } from "@/actions/orders";
import {
  PACKAGES,
  activePromo,
  formatRupiah,
  REVISION_ADDON_PRICE,
} from "@/lib/packages";
import {
  PAGE_FEE_STEP,
  PAGE_LIMITS,
  RUSH_WINDOW_DAYS,
  computePricing,
  parsePages,
  rushSurchargeAmount,
  type PricingResult,
} from "@/lib/pricing";
import { PriceBreakdown } from "@/components/price-breakdown";
import {
  OrderAttachmentsField,
  type SelectedAttachment,
} from "@/components/order-attachments-field";

const inputClass =
  "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10";
const labelClass = "block text-sm font-semibold text-slate-800";
const optionalLabel = "text-xs font-normal text-slate-400";
const hintClass = "mt-1 text-xs leading-relaxed text-slate-500";

type UploadResponse = {
  token?: string;
  error?: string;
  rejected?: boolean;
};

async function readUploadResponse(
  response: Response,
): Promise<UploadResponse | null> {
  try {
    return (await response.json()) as UploadResponse;
  } catch {
    return null;
  }
}

async function discardUploadedTokens(tokens: string[]): Promise<void> {
  if (tokens.length === 0) return;
  try {
    await fetch("/api/order-attachments", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tokens }),
      keepalive: true,
    });
  } catch {
    // File staging lama akan dibersihkan oleh sweep di server.
  }
}

export function OrderForm({
  initialPackage,
  minDate,
}: {
  initialPackage?: string;
  /** Tanggal kalender Jakarta hari ini (YYYY-MM-DD), dari server. */
  minDate: string;
}) {
  const [state, formAction, pending] = useActionState(createOrderAction, {
    error: undefined,
  } as CreateOrderState);

  const fallback =
    initialPackage && PACKAGES.some((pkg) => pkg.id === initialPackage)
      ? initialPackage
      : "standar";

  const [packageId, setPackageId] = useState(fallback);
  const selected = PACKAGES.find((pkg) => pkg.id === packageId) ?? PACKAGES[1];

  const [deadline, setDeadline] = useState("");
  const [pagesInput, setPagesInput] = useState("");

  const [attachments, setAttachments] = useState<SelectedAttachment[]>([]);
  const [attachmentErrors, setAttachmentErrors] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const busy = pending || uploading;

  // Perhitungan yang sama persis dengan server (computePricing), tapi hanya
  // untuk tampilan: server tetap menghitung ulang saat pesanan disimpan.
  const quote = useMemo(() => {
    const pages = parsePages(pagesInput, selected);
    if (!pages.ok || !deadline) {
      return { pages, pricing: null as PricingResult | null };
    }
    return {
      pages,
      pricing: computePricing(
        { package_id: selected.id, pages: pages.value, deadline },
        minDate,
      ),
    };
  }, [pagesInput, selected, deadline, minDate]);

  const pagesError = quote.pages.ok ? null : quote.pages.error;
  const rushError =
    quote.pricing && !quote.pricing.ok ? quote.pricing.error : null;
  const pricing =
    quote.pricing && quote.pricing.ok ? quote.pricing.pricing : null;

  const pricingBlocked = Boolean(pagesError || rushError);

  const rushFee = rushSurchargeAmount(selected);
  const promo = activePromo(selected);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const formData = new FormData(event.currentTarget);
    setAttachmentErrors([]);
    setUploadMessage(null);

    if (attachments.length === 0) {
      formAction(formData);
      return;
    }

    setUploading(true);
    const tokens: string[] = [];

    try {
      for (let index = 0; index < attachments.length; index += 1) {
        const item = attachments[index];
        setUploadMessage(
          `Mengunggah lampiran ${index + 1} dari ${attachments.length}...`,
        );

        const body = new FormData();
        body.append("file", item.file, item.file.name);

        const response = await fetch("/api/order-attachments", {
          method: "POST",
          body,
        });
        const data = await readUploadResponse(response);

        if (!response.ok || !data?.token) {
          if (data?.rejected) {
            setAttachments((current) =>
              current.filter((entry) => entry.key !== item.key),
            );
          }
          setAttachmentErrors([
            data?.error ?? "Lampiran gagal diunggah. Coba lagi.",
          ]);
          await discardUploadedTokens(tokens);
          return;
        }

        tokens.push(data.token);
      }

      for (const token of tokens) {
        formData.append("attachment_tokens", token);
      }
      setUploadMessage("Menyimpan pesanan...");
      formAction(formData);
    } catch {
      await discardUploadedTokens(tokens);
      setAttachmentErrors([
        "Lampiran gagal diunggah karena koneksi bermasalah. Coba lagi.",
      ]);
    } finally {
      setUploading(false);
      setUploadMessage(null);
    }
  }

  return (
    <form
      action={formAction}
      aria-busy={busy}
      onSubmit={handleSubmit}
      className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px]"
    >
      {/* min-w-0: tanpa ini kolom grid memakai min-content sebagai minimum,
          sehingga nama file lampiran yang panjang melebarkan seluruh form. */}
      <div className="min-w-0 space-y-6">
        {state?.error && !busy ? (
          <div
            role="alert"
            className="tk-fade-in flex items-start gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-inset ring-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{state.error}</p>
          </div>
        ) : null}

        <div>
          <label className={labelClass} htmlFor="package_id">
            Paket layanan <span className="text-amber-600">*</span>
          </label>
          <select
            id="package_id"
            name="package_id"
            value={packageId}
            onChange={(event) => setPackageId(event.target.value)}
            className={inputClass}
            required
          >
            {PACKAGES.map((pkg) => (
              <option key={pkg.id} value={pkg.id}>
                {pkg.name} — {formatRupiah(pkg.price)}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={labelClass} htmlFor="title">
              Judul atau topik <span className="text-amber-600">*</span>
            </label>
            <input
              id="title"
              name="title"
              type="text"
              required
              maxLength={200}
              placeholder="Contoh: Pengaruh media sosial terhadap minat belajar mahasiswa"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass} htmlFor="deadline">
              Tenggat waktu <span className="text-amber-600">*</span>
            </label>
            <input
              id="deadline"
              name="deadline"
              type="date"
              required
              min={minDate}
              value={deadline}
              onChange={(event) => setDeadline(event.target.value)}
              className={inputClass}
            />
            {selected.rushPolicy === "surcharge" ? (
              <p className={hintClass}>
                Tenggat hari ini atau besok (paling lambat {RUSH_WINDOW_DAYS}{" "}
                hari) menambah biaya kilat{" "}
                <strong className="font-semibold text-slate-700">
                  {formatRupiah(rushFee)}
                </strong>{" "}
                karena pesanan didahulukan.
              </p>
            ) : selected.rushPolicy === "unavailable" ? (
              <p className={hintClass}>
                Paket ini tidak menyediakan opsi kilat. Pilih tenggat minimal{" "}
                {RUSH_WINDOW_DAYS + 1} hari ke depan.
              </p>
            ) : null}
          </div>

          <div>
            <label className={labelClass} htmlFor="pages">
              Jumlah {selected.pageUnit}{" "}
              {selected.pagePricing ? (
                <span className="text-amber-600">*</span>
              ) : (
                <span className={optionalLabel}>(opsional)</span>
              )}
            </label>
            <input
              id="pages"
              name="pages"
              type="number"
              inputMode="numeric"
              min={PAGE_LIMITS.min}
              max={PAGE_LIMITS.max}
              step={1}
              required={selected.pagePricing}
              value={pagesInput}
              onChange={(event) => setPagesInput(event.target.value)}
              placeholder={selected.pagePricing ? "Contoh: 15" : "Contoh: 12"}
              className={inputClass}
            />
            {selected.pagePricing ? (
              <p className={hintClass}>
                Angka bulat, maksimal {PAGE_LIMITS.max}. Sampai{" "}
                {PAGE_LIMITS.freeUntil} {selected.pageUnit} tanpa biaya
                tambahan; setelah itu biaya naik bertahap +
                {formatRupiah(PAGE_FEE_STEP)}.
              </p>
            ) : (
              <p className={hintClass}>
                Jumlah {selected.pageUnit} tidak memengaruhi harga paket ini.
              </p>
            )}
          </div>

          <div>
            <label className={labelClass} htmlFor="client_name">
              Nama atau Inisial <span className={optionalLabel}>(opsional)</span>
            </label>
            <input
              id="client_name"
              name="client_name"
              type="text"
              maxLength={100}
              placeholder="Nama, inisial, atau panggilan"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass} htmlFor="client_contact">
              Nomor WhatsApp <span className="text-amber-600">*</span>
            </label>
            <input
              id="client_contact"
              name="client_contact"
              type="tel"
              required
              inputMode="tel"
              maxLength={20}
              placeholder="08xxxxxxxxxx"
              className={inputClass}
            />
            <p className={hintClass}>
              Format 08xxxxxxxxxx. Dipakai untuk mengirim draf setengah jadi dan
              progres pesanan.
            </p>
          </div>
        </div>

        <div>
          <label className={labelClass} htmlFor="instructions">
            Instruksi dosen{" "}
            <span className={optionalLabel}>(opsional, bisa menyusul)</span>
          </label>
          <textarea
            id="instructions"
            name="instructions"
            rows={3}
            maxLength={5000}
            placeholder="Rubrik, format khusus, atau catatan dari dosen."
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="sources">
            Sumber wajib{" "}
            <span className={optionalLabel}>(opsional, bisa menyusul)</span>
          </label>
          <textarea
            id="sources"
            name="sources"
            rows={3}
            maxLength={5000}
            placeholder="Daftar referensi atau kutipan yang wajib dipakai."
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="notes">
            Catatan tambahan <span className={optionalLabel}>(opsional)</span>
          </label>
          <textarea
            id="notes"
            name="notes"
            rows={2}
            maxLength={2000}
            placeholder="Hal lain yang perlu kami tahu."
            className={inputClass}
          />
        </div>

        <OrderAttachmentsField
          files={attachments}
          onChange={setAttachments}
          errors={attachmentErrors}
          onErrors={setAttachmentErrors}
          uploadMessage={uploadMessage}
          disabled={busy}
        />

        <section
          aria-labelledby="pricing-heading"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
        >
          <h2
            id="pricing-heading"
            className="text-sm font-bold uppercase tracking-wide text-slate-500"
          >
            Rincian harga
          </h2>

          {pagesError ? (
            <p
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-3 text-xs leading-relaxed text-rose-700 ring-1 ring-inset ring-rose-200"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{pagesError}</span>
            </p>
          ) : rushError ? (
            <p
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900 ring-1 ring-inset ring-amber-200"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{rushError}</span>
            </p>
          ) : pricing ? (
            <div aria-live="polite" className="mt-3">
              <PriceBreakdown
                pricing={pricing}
                total={pricing.total}
                pageUnit={selected.pageUnit}
              />
              {pricing.rush && pricing.rush_surcharge > 0 ? (
                <p className="mt-2 flex items-start gap-2 text-xs leading-relaxed text-amber-800">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Biaya kilat muncul karena tenggatmu hari ini atau besok.
                    Pesanan didahulukan dan dikerjakan duluan.
                  </span>
                </p>
              ) : null}
            </div>
          ) : (
            <p className="mt-3 rounded-xl bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-500">
              Isi jumlah {selected.pageUnit} dan tenggat waktu untuk melihat
              total harga. Total dihitung ulang di server saat pesanan dikirim.
            </p>
          )}
        </section>

        <button
          type="submit"
          disabled={busy || pricingBlocked}
          aria-busy={busy}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-sm transition duration-150 hover:bg-slate-800 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100 motion-reduce:transition-none motion-reduce:active:scale-100 sm:w-auto"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
          ) : (
            <Send className="h-4 w-4" />
          )}
          {uploading
            ? "Mengunggah lampiran..."
            : pending
              ? "Mengirim pesanan..."
              : "Kirim pesanan"}
        </button>

        {pricingBlocked ? (
          <p className="text-xs leading-relaxed text-slate-500">
            Tombol kirim aktif lagi setelah jumlah {selected.pageUnit} dan
            tenggat waktu sesuai ketentuan paket ini.
          </p>
        ) : null}

        <p className="text-xs leading-relaxed text-slate-500">
          Dengan mengirim pesanan, kamu menyetujui bahwa layanan ini bersifat
          pendampingan dan perapian dokumen. Pastikan penggunaannya sesuai
          ketentuan kampus.
        </p>
      </div>

      <aside className="lg:sticky lg:top-24">
        <div
          key={selected.id}
          aria-live="polite"
          className="tk-fade-in rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Ringkasan paket
          </p>
          <h3 className="mt-1 text-lg font-bold text-slate-900">
            {selected.name}
          </h3>

          <div className="mt-3 flex flex-wrap items-baseline gap-2">
            <p className="text-3xl font-extrabold tracking-tight text-slate-900">
              {formatRupiah(selected.price)}
            </p>
            {promo ? (
              <span className="text-sm font-medium text-slate-400 line-through">
                {formatRupiah(promo.compareAtPrice)}
              </span>
            ) : null}
          </div>
          {promo ? (
            <p className="mt-1 inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-800">
              {promo.label}
            </p>
          ) : null}
          <p className="mt-1 text-xs font-medium text-slate-500">
            Termasuk {selected.revisions}× revisi
          </p>

          <ul className="mt-5 space-y-2.5 border-t border-slate-100 pt-5 text-sm text-slate-600">
            {selected.features.map((feature) => (
              <li key={feature} className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>

          <div className="mt-5 space-y-2 rounded-xl bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900 ring-1 ring-inset ring-amber-200">
            <p>
              <strong className="font-semibold">Tanpa bayar di awal.</strong>{" "}
              Pembayaran dilakukan setelah draf setengah jadi dikirim. Butuh
              revisi tambahan? +{formatRupiah(REVISION_ADDON_PRICE)} per revisi.
            </p>
            {selected.pagePricing ? (
              <p>
                Biaya halaman dan biaya kilat terlihat di rincian harga bawah
                ini, dan dihitung ulang oleh server.
              </p>
            ) : null}
          </div>
        </div>
      </aside>
    </form>
  );
}
