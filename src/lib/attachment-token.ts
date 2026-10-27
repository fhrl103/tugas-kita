import { createHmac, timingSafeEqual } from "crypto";
import {
  ATTACHMENT_LIMITS,
  attachmentExtension,
  isAttachmentMime,
  type AttachmentMime,
} from "./attachments";

const TOKEN_TTL_MS = 60 * 60 * 1000;
const MAX_TOKEN_LENGTH = 4096;
const MIN_SECRET_LENGTH = 16;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STAGING_PATTERN =
  /^_staging\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(pdf|doc|docx|jpg|png|webp|heic|heif)$/i;

export interface PendingAttachment {
  id: string;
  name: string;
  mime_type: AttachmentMime;
  size: number;
  staging_path: string;
  expires_at: number;
}

function getSecret(): string | null {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) return null;
  return secret;
}

export function isAttachmentSigningConfigured(): boolean {
  return getSecret() !== null;
}

function sign(encodedPayload: string): string {
  const secret = getSecret();
  if (!secret) throw new Error("SESSION_SECRET belum dikonfigurasi.");
  return createHmac("sha256", secret)
    .update(`attachment:${encodedPayload}`)
    .digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const given = Buffer.from(a, "utf8");
  const expected = Buffer.from(b, "utf8");
  if (given.length !== expected.length) return false;
  return timingSafeEqual(given, expected);
}

export function createAttachmentToken(
  pending: Omit<PendingAttachment, "expires_at">,
  now = Date.now(),
): string {
  const payload: PendingAttachment = {
    ...pending,
    expires_at: now + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  return `${encoded}.${sign(encoded)}`;
}

function isPendingAttachment(value: unknown): value is PendingAttachment {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;

  if (typeof candidate.id !== "string" || !UUID_PATTERN.test(candidate.id)) {
    return false;
  }
  if (typeof candidate.name !== "string" || candidate.name.length === 0) {
    return false;
  }
  if (candidate.name.length > 200) return false;

  if (typeof candidate.mime_type !== "string") return false;
  if (!isAttachmentMime(candidate.mime_type)) return false;

  if (
    typeof candidate.size !== "number" ||
    !Number.isInteger(candidate.size) ||
    candidate.size <= 0 ||
    candidate.size > ATTACHMENT_LIMITS.maxFileBytes
  ) {
    return false;
  }

  if (typeof candidate.staging_path !== "string") return false;
  const match = candidate.staging_path.match(STAGING_PATTERN);
  if (!match) return false;
  if (match[1].toLowerCase() !== candidate.id.toLowerCase()) return false;
  if (
    match[2].toLowerCase() !==
    attachmentExtension(candidate.mime_type as AttachmentMime)
  ) {
    return false;
  }

  if (
    typeof candidate.expires_at !== "number" ||
    !Number.isFinite(candidate.expires_at)
  ) {
    return false;
  }

  return true;
}

/**
 * Memverifikasi token staging. Token ditandatangani server sehingga client
 * tidak bisa mengubah nama, ukuran, tipe, atau path file.
 */
export function verifyAttachmentToken(
  token: string,
  now = Date.now(),
  options: { allowExpired?: boolean } = {},
): PendingAttachment | null {
  if (!getSecret()) return null;
  if (typeof token !== "string" || token.length === 0) return null;
  if (token.length > MAX_TOKEN_LENGTH) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expected = sign(encoded);
  if (!safeEqual(signature, expected)) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return null;
  }

  if (!isPendingAttachment(parsed)) return null;
  if (!options.allowExpired && parsed.expires_at <= now) return null;

  return parsed;
}
