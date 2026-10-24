"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  addRevisionQuota,
  consumeRevision,
  createOrder,
  getOrder,
  setOrderStatus,
} from "@/lib/db";
import { getPackage } from "@/lib/packages";
import { generateTrackingCode } from "@/lib/tracking";
import type { CreateOrderInput, Order } from "@/lib/types";
import { isAdmin } from "@/lib/auth";
import { recordAuthEvent } from "@/lib/audit";
import { checkRateLimit } from "@/lib/rate-limit";
import { getRequestMeta } from "@/lib/request";
import { NEXT_STATUSES, STATUS_META } from "@/lib/status";
import type { OrderStatus } from "@/lib/types";

export type CreateOrderState = { error?: string };

export async function createOrderAction(
  _prevState: CreateOrderState,
  formData: FormData,
): Promise<CreateOrderState> {
  const packageId = String(formData.get("package_id") ?? "");
  const pkg = getPackage(packageId);
  if (!pkg) return { error: "Paket yang dipilih tidak valid." };

  const title = String(formData.get("title") ?? "").trim();
  const deadline = String(formData.get("deadline") ?? "").trim();
  const contact = String(formData.get("client_contact") ?? "").trim();

  if (!title) return { error: "Judul atau topik wajib diisi." };
  if (!deadline) return { error: "Tenggat waktu wajib diisi." };
  if (!contact) {
    return {
      error:
        "Nomor WhatsApp wajib diisi supaya kami bisa mengirim draf dan progres.",
    };
  }

  const deadlineDate = new Date(`${deadline}T23:59:59`);
  if (Number.isNaN(deadlineDate.getTime())) {
    return { error: "Format tenggat waktu tidak valid." };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (deadlineDate < today) {
    return { error: "Tenggat waktu tidak boleh sudah lewat." };
  }

  const { ipHash, userAgent } = await getRequestMeta();
  const rate = await checkRateLimit(`order:${ipHash}`, 5, 60 * 60);
  if (!rate.allowed) {
    await recordAuthEvent(
      "order_blocked",
      ipHash,
      "Batas pembuatan pesanan tercapai.",
      userAgent,
    );
    const minutes = Math.max(1, Math.ceil(rate.retryAfterSeconds / 60));
    return {
      error: `Terlalu banyak pesanan dari jaringan ini. Coba lagi dalam ${minutes} menit.`,
    };
  }

  const order = await createOrderWithTrackingCode({
    package_id: pkg.id,
    title,
    deadline,
    client_name: String(formData.get("client_name") ?? ""),
    client_contact: contact,
    instructions: String(formData.get("instructions") ?? ""),
    sources: String(formData.get("sources") ?? ""),
    length: String(formData.get("length") ?? ""),
    notes: String(formData.get("notes") ?? ""),
  });

  revalidatePath("/admin");
  redirect(`/pesan/${order.id}?baru=1`);
}

const TRACKING_CODE_ATTEMPTS = 5;

/**
 * Membuat pesanan dengan kode pelacakan unik. Benturan kode (jarang) dicoba
 * ulang dengan kode baru; error lain langsung dilempar.
 */
async function createOrderWithTrackingCode(
  input: CreateOrderInput,
): Promise<Order> {
  let lastError: unknown;

  for (let attempt = 0; attempt < TRACKING_CODE_ATTEMPTS; attempt += 1) {
    try {
      return await createOrder({
        ...input,
        tracking_code: generateTrackingCode(),
      });
    } catch (error) {
      lastError = error;
      if (!isUniqueViolation(error)) throw error;
    }
  }

  throw lastError;
}

function isUniqueViolation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /duplicate key|unique|23505/i.test(message);
}

async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}

export async function setStatusAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "") as OrderStatus;
  if (!id || !(status in STATUS_META)) return;

  const order = await getOrder(id);
  if (!order) return;
  if (!NEXT_STATUSES[order.status].includes(status)) return;

  await setOrderStatus(id, status);
  revalidatePath("/admin");
  revalidatePath(`/admin/orders/${id}`);
  revalidatePath(`/pesan/${id}`);
}

export async function addRevisionAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await addRevisionQuota(id, 1);
  revalidatePath("/admin");
  revalidatePath(`/admin/orders/${id}`);
  revalidatePath(`/pesan/${id}`);
}

export async function consumeRevisionAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  try {
    await consumeRevision(id);
  } catch {
    // Kuota habis: biarkan halaman menampilkan status terbaru.
  }
  revalidatePath("/admin");
  revalidatePath(`/admin/orders/${id}`);
  revalidatePath(`/pesan/${id}`);
}
