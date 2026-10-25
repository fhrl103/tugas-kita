import { io } from "next/cache";
import { CheckCircle2 } from "lucide-react";
import {
  countCompletedOrders,
  formatCompletedTasks,
} from "../_lib/completed-orders";

export async function CompletedCount() {
  await io();

  const count = await countCompletedOrders();
  const label = formatCompletedTasks(count);

  if (!label) return null;

  return (
    <p className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-200">
      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </p>
  );
}
