"use client";

import { useRef, type ChangeEvent } from "react";
import {
  AlertCircle,
  Camera,
  FileText,
  Image as ImageIcon,
  Paperclip,
  Upload,
  X,
} from "lucide-react";
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_IMAGE_ACCEPT,
  ATTACHMENT_LIMITS,
  attachmentLabel,
  checkAttachmentCandidate,
  formatFileSize,
  resolveDeclaredMime,
} from "@/lib/attachments";
import { focusRing } from "@/components/ui/styles";

export interface SelectedAttachment {
  key: string;
  file: File;
}

interface OrderAttachmentsFieldProps {
  files: SelectedAttachment[];
  onChange: (files: SelectedAttachment[]) => void;
  errors: string[];
  onErrors: (errors: string[]) => void;
  uploadMessage?: string | null;
  disabled?: boolean;
}

function attachmentKey(file: File): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${file.name}-${file.size}-${file.lastModified}-${Math.random()
    .toString(36)
    .slice(2)}`;
}

function FileTypeIcon({ file }: { file: File }) {
  const mime = resolveDeclaredMime(file);
  if (mime?.startsWith("image/")) {
    return <ImageIcon className="h-4 w-4 shrink-0 text-slate-500" />;
  }
  return <FileText className="h-4 w-4 shrink-0 text-slate-500" />;
}

export function OrderAttachmentsField({
  files,
  onChange,
  errors,
  onErrors,
  uploadMessage,
  disabled = false,
}: OrderAttachmentsFieldProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const totalSize = files.reduce((sum, item) => sum + item.file.size, 0);
  const limitReached = files.length >= ATTACHMENT_LIMITS.maxFiles;

  function addFiles(list: FileList | null): void {
    if (!list || list.length === 0) return;

    const next = [...files];
    const rejected = new Set<string>();

    for (const file of Array.from(list)) {
      const result = checkAttachmentCandidate(
        file,
        next.map((item) => item.file),
      );
      if (!result.ok) {
        rejected.add(result.error);
        continue;
      }
      next.push({ key: attachmentKey(file), file });
    }

    onChange(next);
    onErrors([...rejected]);
  }

  function removeFile(key: string): void {
    onChange(files.filter((item) => item.key !== key));
    onErrors([]);
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    addFiles(event.target.files);
    // Nilai dikosongkan agar file yang sama bisa dipilih lagi setelah dihapus.
    event.target.value = "";
  }

  return (
    <section
      aria-labelledby="attachments-heading"
      className="rounded-2xl border border-dashed border-slate-300 bg-white p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2
            id="attachments-heading"
            className="flex items-center gap-2 text-sm font-semibold text-slate-800"
          >
            <Paperclip className="h-4 w-4 text-slate-500" aria-hidden="true" />
            Lampiran pendukung{" "}
            <span className="text-xs font-normal text-slate-400">
              (opsional)
            </span>
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            Rubrik, instruksi dosen, atau jurnal wajib. Maksimal{" "}
            {ATTACHMENT_LIMITS.maxFiles} file,{" "}
            {formatFileSize(ATTACHMENT_LIMITS.maxFileBytes)} per file, total{" "}
            {formatFileSize(ATTACHMENT_LIMITS.maxTotalBytes)}. Format: PDF,
            Word, JPG, PNG, WebP, HEIC, atau HEIF.
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
          {files.length}/{ATTACHMENT_LIMITS.maxFiles} file
        </span>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={ATTACHMENT_ACCEPT}
        onChange={handleInputChange}
        disabled={disabled || limitReached}
        data-testid="attachment-input"
        className="sr-only"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept={ATTACHMENT_IMAGE_ACCEPT}
        capture="environment"
        onChange={handleInputChange}
        disabled={disabled || limitReached}
        data-testid="attachment-camera-input"
        className="sr-only"
      />

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled || limitReached}
          className={`inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 motion-reduce:transition-none motion-reduce:active:scale-100 sm:w-auto ${focusRing}`}
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          Pilih file
        </button>
        <button
          type="button"
          onClick={() => cameraInputRef.current?.click()}
          disabled={disabled || limitReached}
          className={`inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 motion-reduce:transition-none motion-reduce:active:scale-100 sm:w-auto ${focusRing}`}
        >
          <Camera className="h-4 w-4" aria-hidden="true" />
          Ambil foto
        </button>
      </div>

      {limitReached ? (
        <p className="mt-2 text-xs text-slate-500">
          Batas jumlah file tercapai. Hapus salah satu untuk menambah file
          lain.
        </p>
      ) : (
        <p className="mt-2 text-xs text-slate-500">
          Di ponsel, tombol Ambil foto membuka kamera; tombol Pilih file
          membuka galeri atau penyimpanan.
        </p>
      )}

      {files.length > 0 ? (
        <ul className="mt-4 space-y-2" aria-label="File yang dipilih">
          {files.map((item) => {
            const mime = resolveDeclaredMime(item.file);
            return (
              <li
                key={item.key}
                className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-inset ring-slate-200"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <FileTypeIcon file={item.file} />
                  <div className="min-w-0">
                    <p
                      className="truncate text-sm font-medium text-slate-800"
                      title={item.file.name}
                    >
                      {item.file.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {mime ? attachmentLabel(mime) : "File"} ·{" "}
                      {formatFileSize(item.file.size)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeFile(item.key)}
                  disabled={disabled}
                  aria-label={`Hapus lampiran ${item.file.name}`}
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-rose-50 hover:text-rose-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 motion-reduce:transition-none motion-reduce:active:scale-100 ${focusRing}`}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {files.length > 0 ? (
        <p className="mt-2 text-right text-xs text-slate-500">
          Total {formatFileSize(totalSize)}
        </p>
      ) : null}

      {errors.length > 0 ? (
        <div
          role="alert"
          className="mt-3 space-y-1 rounded-xl bg-rose-50 px-3.5 py-3 text-xs leading-relaxed text-rose-700 ring-1 ring-inset ring-rose-200"
        >
          {errors.map((error) => (
            <p key={error} className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </p>
          ))}
        </div>
      ) : null}

      {uploadMessage ? (
        <p role="status" className="mt-3 text-xs font-medium text-slate-600">
          {uploadMessage}
        </p>
      ) : null}

      <noscript>
        <p className="mt-3 rounded-xl bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900 ring-1 ring-inset ring-amber-200">
          Lampiran memerlukan JavaScript. Kamu tetap bisa mengirim pesanan
          tanpa lampiran.
        </p>
      </noscript>
    </section>
  );
}
