import { Check, XCircle } from "lucide-react";
import { PUBLIC_FLOW, STATUS_META } from "@/lib/status";
import type { OrderStatus } from "@/lib/types";

export function StatusTimeline({ status }: { status: OrderStatus }) {
  if (status === "dibatalkan") {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
        <XCircle className="h-4 w-4" />
        Pesanan ini dibatalkan.
      </div>
    );
  }

  const currentIndex = PUBLIC_FLOW.indexOf(status);

  return (
    <ol className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
      {PUBLIC_FLOW.map((step, index) => {
        const done = index < currentIndex;
        const active = index === currentIndex;
        const meta = STATUS_META[step];

        return (
          <li
            key={step}
            className={`rounded-xl border px-3 py-3 text-xs ${
              active
                ? "border-slate-900 bg-slate-900 text-white"
                : done
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-slate-200 bg-white text-slate-500"
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold">
              {done ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <span
                  className={`grid h-4 w-4 place-items-center rounded-full text-[10px] font-bold ${
                    active ? "bg-white/20" : "bg-slate-100"
                  }`}
                >
                  {index + 1}
                </span>
              )}
              {meta.short}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
