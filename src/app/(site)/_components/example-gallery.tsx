"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import { useRef, useState } from "react";
import type { LandingExample } from "../_lib/landing-content";

export function ExampleGallery({ examples }: { examples: LandingExample[] }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [activeExampleIndex, setActiveExampleIndex] = useState<number | null>(
    null,
  );
  const [activePreviewIndex, setActivePreviewIndex] = useState(0);

  const activeExample =
    activeExampleIndex === null ? null : examples[activeExampleIndex] ?? null;
  const previews = activeExample?.previews ?? [];
  const activePreview = previews[activePreviewIndex] ?? previews[0];

  function openPreview(exampleIndex: number) {
    setActiveExampleIndex(exampleIndex);
    setActivePreviewIndex(0);
    dialogRef.current?.showModal();
  }

  function closePreview() {
    dialogRef.current?.close();
  }

  function showPreview(index: number) {
    if (previews.length < 2) return;
    setActivePreviewIndex(
      ((index % previews.length) + previews.length) % previews.length,
    );
  }

  return (
    <>
      <div className="grid gap-6 sm:grid-cols-2">
        {examples.map((example, index) => {
          const thumbnail = example.previews[0];

          return (
            <article
              key={example.id}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <button
                type="button"
                onClick={() => openPreview(index)}
                aria-label={`Perbesar ${example.kind}: ${example.title}`}
                className="group relative block w-full cursor-zoom-in bg-slate-100 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/40 focus-visible:ring-inset"
              >
                <span className="relative block aspect-video overflow-hidden bg-slate-100">
                  <Image
                    src={thumbnail.src}
                    alt={thumbnail.alt}
                    width={thumbnail.width}
                    height={thumbnail.height}
                    unoptimized
                    className="h-full w-full object-cover object-top transition duration-300 group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-slate-950/0 transition group-hover:bg-slate-950/10 motion-reduce:transition-none"
                  />
                  <span className="absolute left-3 top-3 rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white shadow-sm">
                    CONTOH
                  </span>
                  <span className="absolute right-3 top-3 rounded-full bg-slate-950/75 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
                    {example.previews.length}{" "}
                    {example.kind === "Makalah" ? "halaman" : "slide"}
                  </span>
                  <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-950/80 px-3 py-1.5 text-xs font-semibold text-white shadow-sm">
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Perbesar
                  </span>
                </span>
              </button>

              <div className="p-5">
                <p className="text-xs font-bold uppercase tracking-widest text-amber-600">
                  {example.kind}
                </p>
                <h3 className="mt-1.5 text-base font-bold tracking-tight text-slate-900">
                  {example.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {example.description}
                </p>
                <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                  Contoh format dan kualitas, bukan hasil pesanan tertentu.
                </p>
              </div>
            </article>
          );
        })}
      </div>

      <dialog
        ref={dialogRef}
        aria-label={
          activeExample
            ? `Pratinjau ${activeExample.kind}: ${activeExample.title}`
            : "Pratinjau contoh"
        }
        onClose={() => setActiveExampleIndex(null)}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") showPreview(activePreviewIndex - 1);
          if (event.key === "ArrowRight") showPreview(activePreviewIndex + 1);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) closePreview();
        }}
        className="m-auto max-h-[92svh] w-[94vw] max-w-[1100px] overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 p-0 text-white shadow-2xl backdrop:bg-slate-950/80 backdrop:backdrop-blur-sm"
      >
        {activeExample && activePreview ? (
          <div className="grid max-h-[90svh] w-full min-w-0 grid-rows-[auto_minmax(0,1fr)_auto]">
            <div className="flex min-w-0 items-start justify-between gap-3 border-b border-white/10 px-4 py-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-widest text-amber-300">
                  {activeExample.kind} · CONTOH
                </p>
                <p className="truncate text-sm font-semibold">
                  {activeExample.title}
                </p>
                <p
                  aria-live="polite"
                  className="mt-0.5 text-[11px] text-slate-400"
                >
                  {activePreview.label} · {activePreviewIndex + 1} /{" "}
                  {previews.length}
                </p>
              </div>
              <button
                type="button"
                onClick={closePreview}
                aria-label="Tutup pratinjau"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-300 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="relative flex min-h-0 min-w-0 items-center justify-center overflow-hidden bg-slate-900/70 p-3 sm:p-5">
              {previews.length > 1 ? (
                <button
                  type="button"
                  onClick={() => showPreview(activePreviewIndex - 1)}
                  aria-label="Contoh sebelumnya"
                  className="absolute left-2 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-slate-950/75 text-white shadow-lg transition hover:bg-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:left-4"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
              ) : null}

              <Image
                key={activePreview.src}
                src={activePreview.src}
                alt={activePreview.alt}
                width={activePreview.width}
                height={activePreview.height}
                unoptimized
                className="h-auto max-h-full w-auto max-w-full rounded-md object-contain shadow-2xl"
              />

              {previews.length > 1 ? (
                <button
                  type="button"
                  onClick={() => showPreview(activePreviewIndex + 1)}
                  aria-label="Contoh berikutnya"
                  className="absolute right-2 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-slate-950/75 text-white shadow-lg transition hover:bg-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:right-4"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <p className="min-w-0 border-t border-white/10 px-4 py-3 text-xs leading-relaxed break-words text-slate-300">
              Contoh format dan kualitas, bukan hasil pesanan tertentu. Preview
              hanya menampilkan sebagian halaman/slide; dokumen lengkap tidak
              disediakan.
            </p>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
