import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createAttachmentToken,
  type PendingAttachment,
} from "@/lib/attachment-token";
import {
  AttachmentError,
  createOrderWithAttachments,
  discardPendingAttachments,
  verifyPendingAttachments,
} from "@/lib/order-attachments";
import type { AttachmentStorage } from "@/lib/attachment-storage";
import type { CreateOrderInput, Order } from "@/lib/types";

const SECRET = "test-session-secret-0123456789abcdef";

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", SECRET);
});

let nextId = 0;

function pendingAttachment(overrides: Partial<PendingAttachment> = {}): PendingAttachment {
  nextId += 1;
  const id = `00000000-0000-4000-8000-${String(nextId).padStart(12, "0")}`;
  return {
    id,
    name: "tugas.pdf",
    mime_type: "application/pdf",
    size: 1024,
    staging_path: `_staging/${id}.pdf`,
    expires_at: Date.now() + 60 * 60 * 1000,
    ...overrides,
  };
}

function tokenFor(pending: PendingAttachment): string {
  return createAttachmentToken({
    id: pending.id,
    name: pending.name,
    mime_type: pending.mime_type,
    size: pending.size,
    staging_path: pending.staging_path,
  });
}

class FakeStorage implements AttachmentStorage {
  files = new Map<string, number>();
  moves: Array<{ from: string; to: string }> = [];
  removed: string[] = [];
  staging: string[] = [];

  async putStaging(): Promise<void> {
    throw new Error("tidak dipakai");
  }

  async move(from: string, to: string): Promise<void> {
    const size = this.files.get(from);
    if (size === undefined) throw new Error("file staging tidak ada");
    this.files.delete(from);
    this.files.set(to, size);
    this.moves.push({ from, to });
  }

  async remove(paths: string[]): Promise<void> {
    for (const path of paths) {
      this.files.delete(path);
      this.removed.push(path);
    }
  }

  async read(): Promise<Buffer | null> {
    return null;
  }

  async stat(path: string): Promise<{ size: number } | null> {
    const size = this.files.get(path);
    return size === undefined ? null : { size };
  }

  async sweepStaging(): Promise<number> {
    return 0;
  }
}

function baseOrder(input: CreateOrderInput): Order {
  return {
    id: input.id ?? "order-id",
    tracking_code: null,
    created_at: "2026-10-26T00:00:00.000Z",
    package_id: input.package_id,
    title: input.title,
    deadline: input.deadline,
    client_name: input.client_name ?? "",
    client_contact: input.client_contact,
    instructions: input.instructions ?? "",
    sources: input.sources ?? "",
    length: input.length ?? "",
    notes: input.notes ?? "",
    price: input.price ?? 50_000,
    pricing: input.pricing ?? null,
    status: "baru",
    revisions_quota: 1,
    revisions_used: 0,
    payment_confirmed_at: null,
    half_sent_at: null,
    history: [],
    attachments: input.attachments ?? [],
  };
}

const input: CreateOrderInput = {
  package_id: "standar",
  title: "Judul",
  deadline: "2026-12-31",
  client_contact: "081234567890",
};

describe("verifikasi token staging", () => {
  it("menerima token yang valid", () => {
    const pending = pendingAttachment();
    expect(verifyPendingAttachments([tokenFor(pending)])).toHaveLength(1);
  });

  it("menolak lebih dari lima lampiran", () => {
    const tokens = Array.from({ length: 6 }, () =>
      tokenFor(pendingAttachment()),
    );
    expect(() => verifyPendingAttachments(tokens)).toThrow(
      "Maksimal 5 lampiran per pesanan.",
    );
  });

  it("menolak total ukuran lebih dari 15 MB", () => {
    const tokens = Array.from({ length: 5 }, () =>
      tokenFor(pendingAttachment({ size: 4 * 1024 * 1024 })),
    );
    expect(() => verifyPendingAttachments(tokens)).toThrow(
      "Total ukuran lampiran melebihi batas",
    );
  });

  it("menolak token duplikat dan token rusak", () => {
    const pending = pendingAttachment();
    const token = tokenFor(pending);
    expect(() => verifyPendingAttachments([token, token])).toThrow(
      "lebih dari sekali",
    );
    expect(() => verifyPendingAttachments(["rusak"])).toThrow(
      AttachmentError,
    );
  });
});

describe("pemindahan lampiran saat membuat pesanan", () => {
  it("memindahkan staging ke path final dan menambahkan metadata", async () => {
    const store = new FakeStorage();
    const pending = pendingAttachment();
    store.files.set(pending.staging_path, pending.size);

    const createOrder = vi.fn(async (orderInput: CreateOrderInput) =>
      baseOrder(orderInput),
    );

    const order = await createOrderWithAttachments(input, [pending], {
      store,
      createOrder,
      now: () => new Date("2026-10-26T01:00:00.000Z"),
    });

    expect(store.moves).toHaveLength(1);
    expect(store.moves[0].from).toBe(pending.staging_path);
    expect(store.moves[0].to).toMatch(
      new RegExp(`^orders/${order.id}/${pending.id}\\.pdf$`),
    );
    expect(order.attachments).toEqual([
      {
        id: pending.id,
        name: pending.name,
        mime_type: pending.mime_type,
        size: pending.size,
        storage_path: store.moves[0].to,
        created_at: "2026-10-26T01:00:00.000Z",
      },
    ]);
  });

  it("tidak membuat pesanan jika file staging hilang", async () => {
    const store = new FakeStorage();
    const pending = pendingAttachment();
    const createOrder = vi.fn(async (orderInput: CreateOrderInput) =>
      baseOrder(orderInput),
    );

    await expect(
      createOrderWithAttachments(input, [pending], { store, createOrder }),
    ).rejects.toThrow(AttachmentError);
    expect(createOrder).not.toHaveBeenCalled();
  });

  it("menghapus file final jika penyimpanan pesanan gagal", async () => {
    const store = new FakeStorage();
    const pending = pendingAttachment();
    store.files.set(pending.staging_path, pending.size);

    await expect(
      createOrderWithAttachments(input, [pending], {
        store,
        createOrder: async () => {
          throw new Error("database mati");
        },
      }),
    ).rejects.toThrow("database mati");

    expect(store.files.size).toBe(0);
    expect(store.removed).toHaveLength(1);
    expect(store.removed[0]).toMatch(
      new RegExp(`^orders/[0-9a-f-]+/${pending.id}\\.pdf$`),
    );
  });

  it("tetap membersihkan file bila beberapa lampiran sudah dipindahkan", async () => {
    const store = new FakeStorage();
    const first = pendingAttachment();
    const second = pendingAttachment();
    store.files.set(first.staging_path, first.size);
    store.files.set(second.staging_path, second.size);

    await expect(
      createOrderWithAttachments(input, [first, second], {
        store,
        createOrder: async () => {
          throw new Error("gagal");
        },
      }),
    ).rejects.toThrow("gagal");

    expect(store.removed).toHaveLength(2);
    expect(store.files.size).toBe(0);
  });
});

describe("pembersihan staging", () => {
  it("menghapus staging dari token yang masih bertanda tangan", async () => {
    const store = new FakeStorage();
    const pending = pendingAttachment();
    store.files.set(pending.staging_path, pending.size);

    await discardPendingAttachments([tokenFor(pending)], store);

    expect(store.removed).toEqual([pending.staging_path]);
    expect(store.files.size).toBe(0);
  });

  it("mengabaikan token rusak tanpa menyentuh file", async () => {
    const store = new FakeStorage();
    await discardPendingAttachments(["bukan.token"], store);
    expect(store.removed).toHaveLength(0);
  });
});
