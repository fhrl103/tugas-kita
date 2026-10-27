import { getOrder } from "@/lib/db";
import { isAdmin } from "@/lib/auth";
import {
  attachmentContentDisposition,
  isAttachmentMime,
} from "@/lib/attachments";
import { getAttachmentStorage } from "@/lib/attachment-storage";
import { isOrderId } from "@/lib/order-access";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function notFound(): Response {
  return new Response("Tidak ditemukan", {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; attachmentId: string }> },
): Promise<Response> {
  // Jangan memberi petunjuk apakah file ada kepada pengunjung yang belum
  // login. 404 dipakai untuk semua kegagalan otorisasi.
  if (!(await isAdmin())) return notFound();

  const { id, attachmentId } = await params;
  if (!isOrderId(id) || !UUID_PATTERN.test(attachmentId)) return notFound();

  const order = await getOrder(id);
  if (!order) return notFound();

  const attachment = order.attachments.find(
    (item) => item.id === attachmentId,
  );
  if (!attachment) return notFound();

  let bytes: Buffer | null;
  try {
    bytes = await getAttachmentStorage().read(attachment.storage_path);
  } catch (error) {
    console.error(
      "[attachments] gagal membaca file:",
      error instanceof Error ? error.message : String(error),
    );
    return new Response("Lampiran gagal dibaca.", {
      status: 500,
      headers: { "Cache-Control": "no-store" },
    });
  }

  if (!bytes) return notFound();

  const mime = isAttachmentMime(attachment.mime_type)
    ? attachment.mime_type
    : "application/octet-stream";

  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": attachmentContentDisposition(attachment.name),
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
