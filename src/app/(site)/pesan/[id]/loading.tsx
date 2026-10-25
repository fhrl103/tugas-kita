import { Skeleton } from "@/components/ui/skeleton";

export default function PesanDetailLoading() {
  return (
    <div
      className="mx-auto max-w-6xl px-5 py-12 sm:py-16"
      aria-busy="true"
      aria-live="polite"
    >
      <span className="sr-only">Memuat detail pesanan.</span>
      <Skeleton className="h-4 w-36" />
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Skeleton className="h-8 w-52 max-w-full" />
        <Skeleton className="h-6 w-24 rounded-full" />
      </div>
      <Skeleton className="mt-3 h-4 w-72 max-w-full" />

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <Skeleton className="h-3 w-32" />
            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <Skeleton className="h-3 w-28" />
            <div className="mt-6 space-y-5">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <Skeleton className="h-3 w-36" />
            <Skeleton className="mt-3 h-4 w-full" />
            <Skeleton className="mt-2 h-4 w-4/5" />
            <Skeleton className="mt-5 h-11 w-full" />
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="mt-4 h-8 w-40" />
            <Skeleton className="mt-4 h-2 w-full rounded-full" />
          </div>
        </div>
      </div>
    </div>
  );
}
