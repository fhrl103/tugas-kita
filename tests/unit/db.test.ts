import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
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

    expect(order.price).toBe(30_000);
    expect(order.revisions_quota).toBe(1);
    expect(order.revisions_used).toBe(0);
    expect(order.status).toBe("baru");
    expect(order.title).toBe("Judul uji");
    expect(order.client_name).toBe("Client");
    expect(order.instructions).toBe("Instruksi");
    expect(order.history).toHaveLength(1);
    expect(order.history[0].status).toBe("baru");
    // Pesanan tanpa rincian tetap punya harga katalog dan pricing null.
    expect(order.pricing).toBeNull();
  });

  it("menyimpan rincian harga hasil perhitungan server apa adanya", async () => {
    const pricing = {
      base_price: 20_000,
      page_surcharge: 5_000,
      rush_surcharge: 10_000,
      pages: 28,
      rush: true,
      total: 35_000,
    };

    const order = await db.createOrder({
      ...baseInput("hemat"),
      price: pricing.total,
      pricing,
    });

    expect(order.price).toBe(35_000);
    expect(order.pricing).toEqual(pricing);
    expect((await db.getOrder(order.id))?.pricing).toEqual(pricing);
    expect((await db.listOrders())[0].pricing).toEqual(pricing);
  });

  it("memakai total rincian sebagai harga final, bukan harga katalog", async () => {
    const order = await db.createOrder({
      ...baseInput("plus"),
      price: 75_000,
      pricing: {
        base_price: 60_000,
        page_surcharge: 15_000,
        rush_surcharge: 0,
        pages: 42,
        rush: false,
        total: 75_000,
      },
    });

    expect(order.price).toBe(75_000);
    expect(order.pricing?.base_price).toBe(60_000);
  });

  it("membuang rincian harga yang tidak konsisten dengan total tersimpan", async () => {
    const order = await db.createOrder({
      ...baseInput("hemat"),
      price: 20_000,
      pricing: {
        base_price: 20_000,
        page_surcharge: 5_000,
        rush_surcharge: 0,
        pages: 25,
        rush: false,
        // Sengaja tidak sama dengan 20_000 + 5_000.
        total: 99_000,
      },
    });

    // Harga tetap yang dipercaya adalah kolom price; rincian tidak ditampilkan.
    expect(order.price).toBe(20_000);
    expect(order.pricing).toBeNull();
  });

  it("pesanan lama tanpa kolom pricing tetap terbaca dengan harga aslinya", async () => {
    const created = await db.createOrder(baseInput("standar"));
    const file = join(dataDir, "orders.json");
    const raw = JSON.parse(await readFile(file, "utf8")) as Array<
      Record<string, unknown>
    >;
    // Simulasi baris dari sebelum fitur harga: tidak ada kolom pricing,
    // dan harga tersimpan memakai harga katalog lama.
    delete raw[0].pricing;
    raw[0].price = 50_000;
    await writeFile(file, JSON.stringify(raw), "utf8");

    const order = await db.getOrder(created.id);
    expect(order?.price).toBe(50_000);
    expect(order?.pricing).toBeNull();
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

  it("menyimpan dan membaca metadata lampiran", async () => {
    const attachment = {
      id: "11111111-1111-4111-8111-111111111111",
      name: "rubrik.pdf",
      mime_type: "application/pdf" as const,
      size: 2048,
      storage_path:
        "orders/22222222-2222-4222-8222-222222222222/11111111-1111-4111-8111-111111111111.pdf",
      created_at: "2026-01-01T00:00:00.000Z",
    };

    const order = await db.createOrder({
      ...baseInput("standar"),
      id: "22222222-2222-4222-8222-222222222222",
      attachments: [attachment],
    });

    expect(order.attachments).toEqual([attachment]);
    expect((await db.getOrder(order.id))?.attachments).toEqual([attachment]);
    expect((await db.listOrders())[0].attachments).toEqual([attachment]);
  });

  it("menormalkan pesanan lama tanpa lampiran valid menjadi array kosong", async () => {
    const order = await db.createOrder(baseInput("hemat"));
    const file = join(dataDir, "orders.json");
    const raw = JSON.parse(await readFile(file, "utf8")) as Array<
      Record<string, unknown>
    >;
    raw[0].attachments = [{ id: "rusak" }, null, "bukan-lampiran"];
    await writeFile(file, JSON.stringify(raw), "utf8");

    expect((await db.getOrder(order.id))?.attachments).toEqual([]);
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
