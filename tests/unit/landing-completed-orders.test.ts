import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderStatus } from "@/lib/types";

function ordersWith(...statuses: OrderStatus[]) {
  return statuses.map((status) => ({ status }));
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("counter tugas selesai", () => {
  it("hanya menghitung pesanan berstatus selesai", async () => {
    const { countCompletedOrders } = await import(
      "@/app/(site)/_lib/completed-orders"
    );

    const count = await countCompletedOrders(async () =>
      ordersWith("selesai", "revisi", "selesai", "dibatalkan", "baru"),
    );

    expect(count).toBe(2);
  });

  it("mengembalikan null saat pengambilan data gagal", async () => {
    const { countCompletedOrders } = await import(
      "@/app/(site)/_lib/completed-orders"
    );

    const count = await countCompletedOrders(async () => {
      throw new Error("database tidak tersedia");
    });

    expect(count).toBeNull();
  });

  it("memakai data lokal dan menghitung sepuluh pesanan selesai", async () => {
    const dataDir = await mkdtemp(join(tmpdir(), "tugaskita-landing-"));

    try {
      vi.stubEnv("LOCAL_DATA_DIR", dataDir);
      const db = await import("@/lib/db");

      for (let index = 0; index < 10; index += 1) {
        const order = await db.createOrder({
          package_id: "hemat",
          title: `Pesanan contoh ${index + 1}`,
          deadline: "2026-12-31",
          client_contact: "081234567890",
        });
        await db.setOrderStatus(order.id, "selesai");
      }

      const { countCompletedOrders } = await import(
        "@/app/(site)/_lib/completed-orders"
      );

      await expect(countCompletedOrders()).resolves.toBe(10);
    } finally {
      await rm(dataDir, { recursive: true, force: true });
    }
  });
});

describe("label counter tugas selesai", () => {
  it.each([
    [null, null],
    [0, null],
    [9, null],
    [9.5, null],
    [10, "10 tugas selesai"],
    [12, "12 tugas selesai"],
  ])("mengubah %s menjadi %s", async (count, expected) => {
    const { formatCompletedTasks } = await import(
      "@/app/(site)/_lib/completed-orders"
    );

    expect(formatCompletedTasks(count)).toBe(expected);
  });
});
