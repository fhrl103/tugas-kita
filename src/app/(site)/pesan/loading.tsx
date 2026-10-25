import { Skeleton } from "@/components/ui/skeleton";

export default function PesanLoading() {
  return (
    <div
      className="mx-auto max-w-6xl px-5 py-12 sm:py-16"
      aria-busy="true"
      aria-live="polite"
    >
      <span className="sr-only">Memuat formulir pesanan.</span>
      <Skeleton className="h-4 w-36" />
      <Skeleton className="mt-6 h-10 w-64 max-w-full" />
      <Skeleton className="mt-4 h-4 w-full max-w-2xl" />
      <Skeleton className="mt-2 h-4 w-4/5 max-w-xl" />

      <div className="mt-10 grid items-start gap-8 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Skeleton className="h-16 w-full" />
          <div className="grid gap-5 sm:grid-cols-2">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
          <Skeleton className="h-16 w-full" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-11 w-40" />
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="mt-3 h-6 w-40" />
          <Skeleton className="mt-3 h-8 w-32" />
          <Skeleton className="mt-4 h-3 w-24" />
          <div className="mt-5 space-y-3">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-4 w-full" />
          </div>
          <Skeleton className="mt-6 h-14 w-full" />
        </div>
      </div>
    </div>
  );
}
