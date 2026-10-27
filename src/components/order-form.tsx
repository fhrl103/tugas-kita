"use client";

import { useActionState, useState, type FormEvent } from "react";
import { AlertCircle, Check, Loader2, Send } from "lucide-react";
import { createOrderAction, type CreateOrderState } from "@/actions/orders";
import { PACKAGES, formatRupiah } from "@/lib/packages";
import {
  OrderAttachmentsField,
  type SelectedAttachment,
} from "@/components/order-attachments-field";

const inputClass =
  "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10";
const labelClass = "block text-sm font-semibold text-slate-800";
const optionalLabel = "text-xs font-normal text-slate-400";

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

  const [attachments, setAttachments] = useState<SelectedAttachment[]>([]);
  const [attachmentErrors, setAttachmentErrors] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const busy = pending || uploading;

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
      className="grid items-start gap-8 lg:grid-cols-[1fr_340px]"
    >
      <div className="space-y-6">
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
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass} htmlFor="length">
              Panjang tulisan <span className={optionalLabel}>(opsional)</span>
            </label>
            <input
              id="length"
              name="length"
              type="text"
              maxLength={100}
              placeholder="Contoh: 10–15 halaman"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass} htmlFor="client_name">
              Nama <span className={optionalLabel}>(opsional)</span>
            </label>
            <input
              id="client_name"
              name="client_name"
              type="text"
              maxLength={100}
              placeholder="Nama atau panggilan"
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
            <p className="mt-1 text-xs text-slate-500">
              Format 08xxxxxxxxxx. Dipakai untuk mengirim draf setengah jadi dan progres pesanan.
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
            Catatan tambahan{" "}
            <span className={optionalLabel}>(opsional)</span>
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

        <button
          type="submit"
          disabled={busy}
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
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">
            {formatRupiah(selected.price)}
          </p>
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

          <div className="mt-5 rounded-xl bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900 ring-1 ring-inset ring-amber-200">
            <strong className="font-semibold">Tanpa bayar di awal.</strong>{" "}
            Pembayaran dilakukan setelah draf setengah jadi dikirim. Butuh
            revisi tambahan? +Rp10.000 per revisi.
          </div>
        </div>
      </aside>
    </form>
  );
}
