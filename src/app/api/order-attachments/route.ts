import { randomUUID } from "crypto";
import { after } from "next/server";
import {
  ATTACHMENT_LIMITS,
  attachmentDisplayName,
  attachmentExtension,
  formatFileSize,
  prepareAttachment,
} from "@/lib/attachments";
import {
  createAttachmentToken,
  isAttachmentSigningConfigured,
} from "@/lib/attachment-token";
import { getAttachmentStorage } from "@/lib/attachment-storage";
import { discardPendingAttachments } from "@/lib/order-attachments";
import { checkRateLimit } from "@/lib/rate-limit";
import { getRequestMeta } from "@/lib/request";
import { isSameOriginRequest } from "@/lib/same-origin";
import { recordAuthEvent } from "@/lib/audit";

const MAX_BODY_BYTES = ATTACHMENT_LIMITS.maxFileBytes + 64 * 1024;
const UPLOAD_LIMIT = 40;
const UPLOAD_WINDOW_SECONDS = 60 * 60;
const STAGING_MAX_AGE_MS = 60 * 60 * 1000;
const SWEEP_INTERVAL_MS = 10 * 60 * 1000;

let lastSweepAt = 0;

function json(
  body: Record<string, unknown>,
  status: number,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function scheduleStagingSweep(): void {
  const now = Date.now();
  if (now - lastSweepAt < SWEEP_INTERVAL_MS) return;
  lastSweepAt = now;

  after(async () => {
    try {
      await getAttachmentStorage().sweepStaging(STAGING_MAX_AGE_MS);
    } catch (error) {
      console.error(
        "[attachments] gagal membersihkan staging lama:",
        error instanceof Error ? error.message : String(error),
      );
    }
  });
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request.headers)) {
    return json({ error: "Permintaan unggahan tidak diizinkan." }, 403);
  }

  if (!isAttachmentSigningConfigured()) {
    return json(
      { error: "Lampiran belum dikonfigurasi di server. Hubungi admin." },
      503,
    );
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return json(
      {
        error: `File ditolak: ukuran melebihi batas ${formatFileSize(
          ATTACHMENT_LIMITS.maxFileBytes,
        )} per file.`,
        rejected: true,
      },
      413,
    );
  }

  const { ipHash, userAgent } = await getRequestMeta();
  const rate = await checkRateLimit(
    `attachment-upload:${ipHash}`,
    UPLOAD_LIMIT,
    UPLOAD_WINDOW_SECONDS,
  );
  if (!rate.allowed) {
    await recordAuthEvent(
      "attachment_blocked",
      ipHash,
      "Batas unggahan lampiran tercapai.",
      userAgent,
    );
    const minutes = Math.max(1, Math.ceil(rate.retryAfterSeconds / 60));
    return json(
      {
        error: `Terlalu banyak unggahan lampiran. Coba lagi dalam ${minutes} menit.`,
      },
      429,
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return json({ error: "Data unggahan tidak valid." }, 400);
  }

  const files = formData.getAll("file");
  if (files.length !== 1 || !(files[0] instanceof File)) {
    return json({ error: "Unggah satu file per permintaan." }, 400);
  }

  const file = files[0];
  const name = attachmentDisplayName(file.name);

  if (file.size === 0) {
    return json(
      {
        error: `File "${name}" kosong dan tidak bisa dilampirkan.`,
        rejected: true,
      },
      400,
    );
  }

  if (file.size > ATTACHMENT_LIMITS.maxFileBytes) {
    return json(
      {
        error: `File "${name}" ditolak: ukuran melebihi batas ${formatFileSize(
          ATTACHMENT_LIMITS.maxFileBytes,
        )} per file.`,
        rejected: true,
      },
      413,
    );
  }

  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return json({ error: "File gagal dibaca. Coba lagi." }, 400);
  }

  if (bytes.byteLength > ATTACHMENT_LIMITS.maxFileBytes) {
    return json(
      {
        error: `File "${name}" ditolak: ukuran melebihi batas ${formatFileSize(
          ATTACHMENT_LIMITS.maxFileBytes,
        )} per file.`,
        rejected: true,
      },
      413,
    );
  }

  const prepared = prepareAttachment(bytes, file.name);
  if (!prepared.ok) {
    return json({ error: prepared.error, rejected: true }, 400);
  }

  const id = randomUUID();
  const extension = attachmentExtension(prepared.value.mime_type);
  const stagingPath = `_staging/${id}.${extension}`;

  let token: string;
  try {
    token = createAttachmentToken({
      id,
      name: prepared.value.name,
      mime_type: prepared.value.mime_type,
      size: prepared.value.size,
      staging_path: stagingPath,
    });
  } catch (error) {
    console.error(
      "[attachments] gagal membuat token:",
      error instanceof Error ? error.message : String(error),
    );
    return json({ error: "Lampiran gagal disiapkan. Coba lagi." }, 500);
  }

  try {
    await getAttachmentStorage().putStaging(
      stagingPath,
      bytes,
      prepared.value.mime_type,
    );
  } catch (error) {
    console.error(
      "[attachments] gagal menyimpan file staging:",
      error instanceof Error ? error.message : String(error),
    );
    return json(
      { error: "Lampiran gagal disimpan. Coba lagi sebentar lagi." },
      500,
    );
  }

  scheduleStagingSweep();

  return json(
    {
      token,
      name: prepared.value.name,
      size: prepared.value.size,
      mime_type: prepared.value.mime_type,
    },
    201,
  );
}

export async function DELETE(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request.headers)) {
    return json({ error: "Permintaan tidak diizinkan." }, 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Data tidak valid." }, 400);
  }

  const tokens =
    body &&
    typeof body === "object" &&
    Array.isArray((body as { tokens?: unknown }).tokens)
      ? (body as { tokens: unknown[] }).tokens
      : null;

  if (
    !tokens ||
    tokens.length > 20 ||
    tokens.some((token) => typeof token !== "string")
  ) {
    return json({ error: "Data tidak valid." }, 400);
  }

  await discardPendingAttachments(tokens as string[]);
  return new Response(null, {
    status: 204,
    headers: { "Cache-Control": "no-store" },
  });
}
