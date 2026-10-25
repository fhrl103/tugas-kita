import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let db: typeof import("@/lib/db");
let dataDir: string;

function baseInput(packageId: "hemat" | "standar" | "plus" | "ppt") {
  return {
    package_id: packageId,
    title: "  Judul uji  ",
    deadline: "2026-12-31",
    client_contact: "081234567890",
    client_name: "  Client  ",
    instructions: "  Instruksi  ",
    sources: "",
    length: "10 halaman",
    notes: "",
  };
}

beforeEach(async () => {
  vi.resetModules();
  dataDir = await mkdtemp(join(tmpdir(), "tugaskita-db-"));
  vi.stubEnv("LOCAL_DATA_DIR", dataDir);
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
  db = await import("@/lib/db");
});

afterEach(async () => {
  vi.useRealTimers();
  await rm(dataDir, { recursive: true, force: true });
});

describe("penyimpanan pesanan lokal", () => {
  it("memakai mode lokal saat Supabase tidak dikonfigurasi", () => {
    expect(db.isUsingSupabase()).toBe(false);
  });

  it("membuat pesanan dengan harga dan kuota dari paket", async () => {
    const order = await db.createOrder(baseInput("standar"));

    expect(order.price).toBe(50_000);
    expect(order.revisions_quota).toBe(1);
    expect(order.revisions_used).toBe(0);
    expect(order.status).toBe("baru");
    expect(order.title).toBe("Judul uji");
    expect(order.client_name).toBe("Client");
    expect(order.instructions).toBe("Instruksi");
    expect(order.history).toHaveLength(1);
    expect(order.history[0].status).toBe("baru");
  });

  it("mengambil pesanan berdasarkan id dan mendaftar terbaru dulu", async () => {
    const first = await db.createOrder(baseInput("hemat"));
    vi.advanceTimersByTime(1_000);
    const second = await db.createOrder(baseInput("plus"));

    expect((await db.getOrder(first.id))?.id).toBe(first.id);
    expect(await db.getOrder("tidak-ada")).toBeNull();

    const orders = await db.listOrders();
    expect(orders.map((order) => order.id)).toEqual([second.id, first.id]);
  });

  it("mencatat waktu draf setengah dan konfirmasi pembayaran", async () => {
    const order = await db.createOrder(baseInput("hemat"));

    const half = await db.setOrderStatus(order.id, "setengah_jadi");
    expect(half.half_sent_at).toBeTruthy();
    expect(half.payment_confirmed_at).toBeNull();

    const paid = await db.setOrderStatus(order.id, "dibayar");
    expect(paid.payment_confirmed_at).toBeTruthy();
    expect(paid.history.map((event) => event.status)).toEqual([
      "baru",
      "setengah_jadi",
      "dibayar",
    ]);
  });

  it("menambah kuota revisi dan menggunakannya sampai habis", async () => {
    const order = await db.createOrder(baseInput("hemat"));

    const added = await db.addRevisionQuota(order.id);
    expect(added.revisions_quota).toBe(2);

    await db.consumeRevision(order.id);
    const used = await db.consumeRevision(order.id);
    expect(used.revisions_used).toBe(2);

    await expect(db.consumeRevision(order.id)).rejects.toThrow(
      "Kuota revisi sudah habis",
    );
  });

  it("mencari pesanan berdasarkan kode pelacakan", async () => {
    const tracked = await db.createOrder({
      ...baseInput("standar"),
      tracking_code: "TK-AB2345",
    });
    await db.createOrder(baseInput("hemat"));

    expect((await db.getOrderByTrackingCode("TK-AB2345"))?.id).toBe(tracked.id);
    expect(await db.getOrderByTrackingCode("TK-ZZ9999")).toBeNull();
  });

  it("pesanan tanpa kode pelacakan tidak ikut terbaca lewat kode", async () => {
    await db.createOrder(baseInput("hemat"));
    expect(await db.getOrderByTrackingCode("")).toBeNull();
  });

  it("menolak paket yang tidak dikenal", async () => {
    await expect(
      db.createOrder({
        ...baseInput("hemat"),
        package_id: "tidak-ada" as "hemat",
      }),
    ).rejects.toThrow("Paket tidak dikenal");
  });
});
