import { Skeleton } from "@/components/ui/skeleton";

export default function LacakLoading() {
  return (
    <div
      className="mx-auto max-w-xl px-5 py-12 sm:py-16"
      aria-busy="true"
      aria-live="polite"
    >
      <span className="sr-only">Memuat formulir pelacakan pesanan.</span>
      <Skeleton className="h-9 w-56 max-w-full" />
      <Skeleton className="mt-4 h-4 w-full" />
      <Skeleton className="mt-2 h-4 w-4/5" />

      <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="space-y-4">
          <div>
            <Skeleton className="h-4 w-28" />
            <Skeleton className="mt-2 h-11 w-full" />
          </div>
          <div>
            <Skeleton className="h-4 w-40" />
            <Skeleton className="mt-2 h-11 w-full" />
          </div>
          <Skeleton className="h-11 w-full" />
        </div>
      </div>
    </div>
  );
}
