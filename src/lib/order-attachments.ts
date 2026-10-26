import { randomUUID } from "crypto";
import {
  ATTACHMENT_LIMITS,
  attachmentExtension,
} from "./attachments";
import { getAttachmentStorage, type AttachmentStorage } from "./attachment-storage";
import {
  verifyAttachmentToken,
  type PendingAttachment,
} from "./attachment-token";
import type { CreateOrderInput, Order, OrderAttachment } from "./types";

/** Kesalahan yang aman ditampilkan ke client. */
export class AttachmentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AttachmentError";
  }
}

/**
 * Memverifikasi token staging sebelum ada file yang dipindahkan. Semua
 * pemeriksaan yang bergantung pada banyak file dilakukan di sini.
 */
export function verifyPendingAttachments(
  tokens: string[],
  now = Date.now(),
): PendingAttachment[] {
  if (tokens.length === 0) return [];
  if (tokens.length > ATTACHMENT_LIMITS.maxFiles) {
    throw new AttachmentError(
      `Maksimal ${ATTACHMENT_LIMITS.maxFiles} lampiran per pesanan.`,
    );
  }

  const seen = new Set<string>();
  const pending: PendingAttachment[] = [];
  let totalSize = 0;

  for (const token of tokens) {
    const attachment = verifyAttachmentToken(token, now);
    if (!attachment) {
      throw new AttachmentError(
        "Lampiran kedaluwarsa atau tidak valid. Hapus lampiran lalu pilih ulang.",
      );
    }
    if (seen.has(attachment.id)) {
      throw new AttachmentError(
        "Ada lampiran yang terkirim lebih dari sekali. Hapus lalu pilih ulang.",
      );
    }

    seen.add(attachment.id);
    totalSize += attachment.size;
    pending.push(attachment);
  }

  if (totalSize > ATTACHMENT_LIMITS.maxTotalBytes) {
    throw new AttachmentError(
      "Total ukuran lampiran melebihi batas yang diizinkan.",
    );
  }

  return pending;
}

/**
 * Menghapus file staging. Token yang sudah kedaluwarsa tetap boleh dihapus
 * selama tanda tangannya valid, supaya percobaan yang gagal tidak meninggalkan
 * file yatim.
 */
export async function discardPendingAttachments(
  tokens: string[],
  store?: AttachmentStorage,
): Promise<void> {
  if (tokens.length === 0) return;

  const paths = new Set<string>();
  for (const token of tokens) {
    const attachment = verifyAttachmentToken(token, Date.now(), {
      allowExpired: true,
    });
    if (attachment) paths.add(attachment.staging_path);
  }
  if (paths.size === 0) return;

  try {
    await (store ?? getAttachmentStorage()).remove([...paths]);
  } catch (error) {
    console.error(
      "[attachments] gagal membersihkan file staging:",
      error instanceof Error ? error.message : String(error),
    );
  }
}

export interface CreateOrderWithAttachmentsDeps {
  createOrder: (input: CreateOrderInput) => Promise<Order>;
  store?: AttachmentStorage;
  now?: () => Date;
}

/**
 * Memindahkan file dari staging ke lokasi final lalu membuat pesanan. Jika
 * pembuatan pesanan gagal, file final yang sudah dipindahkan ikut dihapus.
 */
export async function createOrderWithAttachments(
  input: CreateOrderInput,
  pending: PendingAttachment[],
  deps: CreateOrderWithAttachmentsDeps,
): Promise<Order> {
  const store = deps.store ?? getAttachmentStorage();
  const orderId = randomUUID();
  const createdAt = (deps.now?.() ?? new Date()).toISOString();
  const promoted: string[] = [];
  const attachments: OrderAttachment[] = [];

  try {
    for (const item of pending) {
      const info = await store.stat(item.staging_path);
      if (!info) {
        throw new AttachmentError(
          "Lampiran tidak ditemukan atau sudah kedaluwarsa. Hapus lalu pilih ulang.",
        );
      }
      if (info.size !== item.size) {
        throw new AttachmentError(
          "Ukuran lampiran berubah saat diproses. Hapus lalu pilih ulang.",
        );
      }

      const storagePath = `orders/${orderId}/${item.id}.${attachmentExtension(
        item.mime_type,
      )}`;
      await store.move(item.staging_path, storagePath);
      promoted.push(storagePath);

      attachments.push({
        id: item.id,
        name: item.name,
        mime_type: item.mime_type,
        size: item.size,
        storage_path: storagePath,
        created_at: createdAt,
      });
    }

    return await deps.createOrder({
      ...input,
      id: orderId,
      attachments,
    });
  } catch (error) {
    try {
      await store.remove(promoted);
    } catch (cleanupError) {
      console.error(
        "[attachments] gagal menghapus file setelah pesanan gagal:",
        cleanupError instanceof Error
          ? cleanupError.message
          : String(cleanupError),
      );
    }
    throw error;
  }
}
