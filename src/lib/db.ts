import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import type {
  CreateOrderInput,
  Order,
  OrderAttachment,
  OrderPricing,
  OrderStatus,
  StatusEvent,
} from "./types";
import {
  ATTACHMENT_LIMITS,
  attachmentExtension,
  isAttachmentMime,
} from "./attachments";
import { getPackage, REVISION_ADDON_PRICE, formatRupiah } from "./packages";
import { getSupabaseClient } from "./supabase";

const TABLE = "orders";

const supabase = getSupabaseClient();

const DATA_DIR =
  process.env.LOCAL_DATA_DIR || path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "orders.json");

let lock: Promise<unknown> = Promise.resolve();

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeAttachment(value: unknown): OrderAttachment | null {
  if (!value || typeof value !== "object") return null;
  const attachment = value as Record<string, unknown>;

  if (
    typeof attachment.id !== "string" ||
    !UUID_PATTERN.test(attachment.id)
  ) {
    return null;
  }
  if (
    typeof attachment.name !== "string" ||
    attachment.name.length === 0 ||
    attachment.name.length > 200
  ) {
    return null;
  }
  if (
    typeof attachment.mime_type !== "string" ||
    !isAttachmentMime(attachment.mime_type)
  ) {
    return null;
  }
  if (
    typeof attachment.size !== "number" ||
    !Number.isInteger(attachment.size) ||
    attachment.size <= 0 ||
    attachment.size > ATTACHMENT_LIMITS.maxFileBytes
  ) {
    return null;
  }

  const mime = attachment.mime_type as OrderAttachment["mime_type"];

  if (typeof attachment.storage_path !== "string") return null;
  const pathParts = attachment.storage_path.split("/");
  if (
    pathParts.length !== 3 ||
    pathParts[0] !== "orders" ||
    !UUID_PATTERN.test(pathParts[1])
  ) {
    return null;
  }

  const fileName = pathParts[2];
  const extensionAt = fileName.lastIndexOf(".");
  if (extensionAt <= 0) return null;
  if (
    fileName.slice(0, extensionAt).toLowerCase() !==
    attachment.id.toLowerCase()
  ) {
    return null;
  }
  if (
    fileName.slice(extensionAt + 1).toLowerCase() !==
    attachmentExtension(mime)
  ) {
    return null;
  }

  if (typeof attachment.created_at !== "string") return null;

  return {
    id: attachment.id,
    name: attachment.name,
    mime_type: mime,
    size: attachment.size,
    storage_path: attachment.storage_path,
    created_at: attachment.created_at,
  };
}

function normalizeAttachments(value: unknown): OrderAttachment[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(normalizeAttachment)
    .filter((attachment): attachment is OrderAttachment => attachment !== null);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/**
 * Memeriksa rincian harga tersimpan. Rincian yang tidak konsisten dengan
 * total (kolom `price`) dibuang supaya UI selalu bisa menampilkan satu angka
 * yang benar: nominal `price` tanpa rincian, bukan dua angka bertabrakan.
 */
export function normalizePricing(
  value: unknown,
  expectedTotal: number | null = null,
): OrderPricing | null {
  if (!value || typeof value !== "object") return null;
  const pricing = value as Record<string, unknown>;

  if (!isNonNegativeInteger(pricing.base_price)) return null;
  if (!isNonNegativeInteger(pricing.page_surcharge)) return null;
  if (!isNonNegativeInteger(pricing.rush_surcharge)) return null;
  if (!isNonNegativeInteger(pricing.total)) return null;

  if (
    pricing.base_price + pricing.page_surcharge + pricing.rush_surcharge !==
    pricing.total
  ) {
    return null;
  }

  if (expectedTotal !== null && pricing.total !== expectedTotal) return null;

  if (pricing.pages !== null) {
    if (!isNonNegativeInteger(pricing.pages) || pricing.pages <= 0) return null;
  }

  if (typeof pricing.rush !== "boolean") return null;

  return {
    base_price: pricing.base_price,
    page_surcharge: pricing.page_surcharge,
    rush_surcharge: pricing.rush_surcharge,
    pages: pricing.pages === null ? null : pricing.pages,
    rush: pricing.rush,
    total: pricing.total,
  };
}

/**
 * Data lama (sebelum fitur lampiran dan rincian harga) tidak punya field
 * attachments/pricing. Bentuk apa pun yang tidak valid dibuang supaya halaman
 * admin tidak crash dan pesanan lama tetap tampil dengan harganya sendiri.
 */
function normalizeOrder(order: Order): Order {
  return {
    ...order,
    attachments: normalizeAttachments(
      (order as Order & { attachments?: unknown }).attachments,
    ),
    pricing: normalizePricing(
      (order as Order & { pricing?: unknown }).pricing,
      order.price,
    ),
  };
}

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = lock.then(fn, fn);
  lock = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function readLocal(): Promise<Order[]> {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as Order[];
    return parsed.map(normalizeOrder);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

async function writeLocal(orders: Order[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(orders, null, 2), "utf8");
}

function nowIso(): string {
  return new Date().toISOString();
}

export function isUsingSupabase(): boolean {
  return supabase !== null;
}

export async function createOrder(input: CreateOrderInput): Promise<Order> {
  const pkg = getPackage(input.package_id);
  if (!pkg) throw new Error("Paket tidak dikenal.");

  const now = nowIso();
  // Rincian harga selalu dihitung server (validateOrderFields). Kalau rincian
  // yang valid ada, totalnya menjadi harga final; kalau tidak, harga katalog
  // paket dipakai supaya pesanan tanpa rincian tetap punya nominal.
  const pricing = normalizePricing(input.pricing ?? null, input.price ?? null);
  const price = pricing ? pricing.total : (input.price ?? pkg.price);

  const order: Order = {
    id: input.id ?? randomUUID(),
    tracking_code: input.tracking_code ?? null,
    created_at: now,
    package_id: pkg.id,
    title: input.title.trim(),
    deadline: input.deadline,
    client_name: input.client_name?.trim() ?? "",
    client_contact: input.client_contact.trim(),
    instructions: input.instructions?.trim() ?? "",
    sources: input.sources?.trim() ?? "",
    length: input.length?.trim() ?? "",
    notes: input.notes?.trim() ?? "",
    price,
    pricing,
    status: "baru",
    revisions_quota: pkg.revisions,
    revisions_used: 0,
    payment_confirmed_at: null,
    half_sent_at: null,
    history: [
      {
        status: "baru",
        at: now,
        note: "Pesanan dibuat dan menunggu dikerjakan.",
      },
    ],
    attachments: normalizeAttachments(input.attachments),
  };

  if (supabase) {
    const { error } = await supabase.from(TABLE).insert(order);
    if (error) throw new Error(error.message);
    return order;
  }

  return withLock(async () => {
    const orders = await readLocal();
    orders.unshift(order);
    await writeLocal(orders);
    return order;
  });
}

export async function getOrder(id: string): Promise<Order | null> {
  if (supabase) {
    const { data, error } = await supabase
      .from(TABLE)
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? normalizeOrder(data as Order) : null;
  }

  const orders = await readLocal();
  return orders.find((order) => order.id === id) ?? null;
}

export async function getOrderByTrackingCode(
  code: string,
): Promise<Order | null> {
  if (supabase) {
    const { data, error } = await supabase
      .from(TABLE)
      .select("*")
      .eq("tracking_code", code)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? normalizeOrder(data as Order) : null;
  }

  const orders = await readLocal();
  return orders.find((order) => order.tracking_code === code) ?? null;
}

export async function listOrders(): Promise<Order[]> {
  if (supabase) {
    const { data, error } = await supabase
      .from(TABLE)
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return ((data as Order[] | null) ?? []).map(normalizeOrder);
  }

  const orders = await readLocal();
  return [...orders].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

async function mutateOrder(
  id: string,
  mutate: (order: Order) => Order,
): Promise<Order> {
  if (supabase) {
    const current = await getOrder(id);
    if (!current) throw new Error("Pesanan tidak ditemukan.");
    const next = mutate({ ...current, history: [...current.history] });
    const { data, error } = await supabase
      .from(TABLE)
      .update(next)
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return normalizeOrder(data as Order);
  }

  return withLock(async () => {
    const orders = await readLocal();
    const index = orders.findIndex((order) => order.id === id);
    if (index < 0) throw new Error("Pesanan tidak ditemukan.");
    const current = orders[index];
    const next = mutate({ ...current, history: [...current.history] });
    orders[index] = next;
    await writeLocal(orders);
    return next;
  });
}

export async function setOrderStatus(
  id: string,
  status: OrderStatus,
  note?: string,
): Promise<Order> {
  const at = nowIso();
  return mutateOrder(id, (order) => {
    order.status = status;
    if (status === "dibayar" && !order.payment_confirmed_at) {
      order.payment_confirmed_at = at;
    }
    if (status === "setengah_jadi" && !order.half_sent_at) {
      order.half_sent_at = at;
    }
    order.history.push({ status, at, note });
    return order;
  });
}

export async function addRevisionQuota(
  id: string,
  amount = 1,
): Promise<Order> {
  return mutateOrder(id, (order) => {
    order.revisions_quota += amount;
    order.history.push({
      status: order.status,
      at: nowIso(),
      note: `Kuota revisi ditambah ${amount} (add-on ${formatRupiah(REVISION_ADDON_PRICE)}/revisi).`,
    });
    return order;
  });
}

export async function consumeRevision(id: string): Promise<Order> {
  return mutateOrder(id, (order) => {
    if (order.revisions_used >= order.revisions_quota) {
      throw new Error("Kuota revisi sudah habis. Tambah kuota terlebih dahulu.");
    }
    order.revisions_used += 1;
    order.history.push({
      status: order.status,
      at: nowIso(),
      note: `Revisi ke-${order.revisions_used} digunakan.`,
    });
    return order;
  });
}

export type { StatusEvent };
