import { listOrders } from "@/lib/db";
import { getSupabaseClient } from "@/lib/supabase";
import type { OrderStatus } from "@/lib/types";

export const COMPLETED_TASKS_MINIMUM = 10;

type OrderWithStatus = { status: OrderStatus };

export function formatCompletedTasks(count: number | null): string | null {
  if (count === null || !Number.isInteger(count)) return null;
  if (count < COMPLETED_TASKS_MINIMUM) return null;
  return `${count} tugas selesai`;
}

/**
 * Mengambil jumlah pesanan berstatus selesai tanpa mengekspos data pesanan.
 * Semua kegagalan data dikembalikan sebagai null agar landing page tetap aman.
 */
export async function countCompletedOrders(
  loadLocalOrders: () => Promise<OrderWithStatus[]> = listOrders,
): Promise<number | null> {
  try {
    const supabase = getSupabaseClient();

    if (supabase) {
      const { count, error } = await supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("status", "selesai");

      if (error) throw new Error(error.message);
      return count ?? 0;
    }

    const orders = await loadLocalOrders();
    return orders.filter((order) => order.status === "selesai").length;
  } catch {
    return null;
  }
}
