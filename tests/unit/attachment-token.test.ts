import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createAttachmentToken,
  isAttachmentSigningConfigured,
  verifyAttachmentToken,
} from "@/lib/attachment-token";

const SECRET = "test-session-secret-0123456789abcdef";

const pending = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "tugas.pdf",
  mime_type: "application/pdf" as const,
  size: 1024,
  staging_path: "_staging/11111111-1111-4111-8111-111111111111.pdf",
};

describe("token staging lampiran", () => {
  beforeEach(() => {
    vi.stubEnv("SESSION_SECRET", SECRET);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("membuat token yang bisa diverifikasi", () => {
    const now = Date.now();
    const token = createAttachmentToken(pending, now);
    expect(verifyAttachmentToken(token, now)).toEqual({
      ...pending,
      expires_at: now + 60 * 60 * 1000,
    });
  });

  it("menolak token yang diubah", () => {
    const token = createAttachmentToken(pending);
    const [payload, signature] = token.split(".");
    const changed = `${payload.slice(0, -1)}x.${signature}`;
    expect(verifyAttachmentToken(changed)).toBeNull();
  });

  it("menolak token kedaluwarsa, tetapi tetap bisa dipakai untuk cleanup", () => {
    const now = Date.now();
    const token = createAttachmentToken(pending, now);
    expect(verifyAttachmentToken(token, now + 60 * 60 * 1000 + 1)).toBeNull();
    expect(
      verifyAttachmentToken(token, now + 60 * 60 * 1000 + 1, {
        allowExpired: true,
      }),
    ).not.toBeNull();
  });

  it("fail-closed jika secret tidak dikonfigurasi", () => {
    vi.stubEnv("SESSION_SECRET", "");
    expect(isAttachmentSigningConfigured()).toBe(false);
    expect(() => createAttachmentToken(pending)).toThrow();
    expect(verifyAttachmentToken("apa.saja")).toBeNull();
  });
});
