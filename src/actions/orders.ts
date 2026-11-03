"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import {
  addRevisionQuota,
  consumeRevision,
  createOrder,
  getOrder,
  setOrderStatus,
} from "@/lib/db";
import { generateTrackingCode } from "@/lib/tracking";
import { validateOrderFields } from "@/lib/validation";
import type { CreateOrderInput, Order } from "@/lib/types";
import { isAdmin } from "@/lib/auth";
import { grantOrderAccess } from "@/lib/order-access";
import { recordAuthEvent } from "@/lib/audit";
import {
  AttachmentError,
  createOrderWithAttachments,
  discardPendingAttachments,
  verifyPendingAttachments,
} from "@/lib/order-attachments";
import { sendOrderNotification } from "@/lib/notify";
import { checkRateLimit } from "@/lib/rate-limit";
import { getRequestMeta } from "@/lib/request";
import { NEXT_STATUSES, STATUS_META } from "@/lib/status";
import type { OrderStatus } from "@/lib/types";

export type CreateOrderState = { error?: string };

export async function createOrderAction(
  _prevState: CreateOrderState,
  formData: FormData,
): Promise<CreateOrderState> {
  const attachmentTokens = formData
    .getAll("attachment_tokens")
    .map((value) => String(value))
    .filter((value) => value.length > 0);

  let order: Order | null = null;

  try {
    const validated = validateOrderFields(
      {
        package_id: String(formData.get("package_id") ?? ""),
        title: String(formData.get("title") ?? ""),
        deadline: String(formData.get("deadline") ?? ""),
        client_name: String(formData.get("client_name") ?? ""),
        client_contact: String(formData.get("client_contact") ?? ""),
        instructions: String(formData.get("instructions") ?? ""),
        sources: String(formData.get("sources") ?? ""),
        pages: String(formData.get("pages") ?? ""),
        notes: String(formData.get("notes") ?? ""),
      },
      new Date(),
    );
    if (!validated.ok) return { error: validated.error };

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

    // Verifikasi token sebelum file apa pun dipindahkan. Pesanan tanpa
    // lampiran tetap memakai jalur lama tanpa menyentuh storage.
    const pendingAttachments = verifyPendingAttachments(attachmentTokens);

    order =
      pendingAttachments.length === 0
        ? await createOrderWithTrackingCode(validated.value)
        : await createOrderWithAttachments(
            validated.value,
            pendingAttachments,
            { createOrder: createOrderWithTrackingCode },
          );
  } catch (error) {
    if (error instanceof AttachmentError) {
      return { error: error.message };
    }
    console.error(
      "[orders] gagal membuat pesanan:",
      error instanceof Error ? error.message : String(error),
    );
    return {
      error:
        attachmentTokens.length > 0
          ? "Pesanan gagal disimpan sehingga lampiran sudah dibersihkan. Coba kirim lagi."
          : "Pesanan gagal disimpan. Coba kirim lagi.",
    };
  } finally {
    if (!order) {
      await discardPendingAttachments(attachmentTokens);
    }
  }

  // Pembuat pesanan langsung boleh membuka halaman statusnya tanpa
  // verifikasi ulang; cookie ini terikat ke pesanan tersebut saja.
  await grantOrderAccess(order.id);

  // Notifikasi dijalankan setelah respons terkirim: client tidak menunggu,
  // dan kegagalan Telegram tidak bisa menggagalkan pesanan yang sudah ada.
  const createdOrder = order;
  after(() => sendOrderNotification(createdOrder));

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
