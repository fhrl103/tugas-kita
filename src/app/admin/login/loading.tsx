import { Skeleton } from "@/components/ui/skeleton";

export default function AdminLoginLoading() {
  return (
    <div
      className="grid min-h-screen place-items-center px-5 py-16"
      aria-busy="true"
      aria-live="polite"
    >
      <span className="sr-only">Memuat halaman masuk admin.</span>
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-8 w-8 rounded-lg" />
          <div>
            <Skeleton className="h-4 w-24" />
            <Skeleton className="mt-1 h-3 w-20" />
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="mt-2 h-4 w-full" />
          <div className="mt-5 space-y-4">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        </div>
      </div>
    </div>
  );
}
