import { mkdtemp, rm, stat, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AttachmentStorage } from "@/lib/attachment-storage";

const PDF = Buffer.from("%PDF-1.7\n%%EOF\n");
const STAGING = "_staging/11111111-1111-4111-8111-111111111111.pdf";
const FINAL =
  "orders/22222222-2222-4222-8222-222222222222/11111111-1111-4111-8111-111111111111.pdf";

let storage: AttachmentStorage;
let dataDir: string;

beforeEach(async () => {
  vi.resetModules();
  dataDir = await mkdtemp(join(tmpdir(), "tugaskita-attachments-"));
  vi.stubEnv("LOCAL_DATA_DIR", dataDir);
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  const storageModule = await import("@/lib/attachment-storage");
  storage = storageModule.getAttachmentStorage();
});

afterEach(async () => {
  await rm(dataDir, { recursive: true, force: true });
});

describe("penyimpanan lampiran lokal", () => {
  it("menulis staging, memindahkan, membaca, dan menghapus file", async () => {
    await storage.putStaging(STAGING, PDF, "application/pdf");
    expect(await storage.stat(STAGING)).toEqual({ size: PDF.byteLength });

    await storage.move(STAGING, FINAL);
    expect(await storage.stat(STAGING)).toBeNull();
    expect(await storage.read(FINAL)).toEqual(PDF);

    await storage.remove([FINAL]);
    expect(await storage.read(FINAL)).toBeNull();
  });

  it("menolak path keluar dari direktori lampiran", async () => {
    await expect(
      storage.putStaging("../evil.pdf", PDF, "application/pdf"),
    ).rejects.toThrow("Path staging tidak valid");
    await expect(
      storage.move(STAGING, "../../evil.pdf"),
    ).rejects.toThrow("Path lampiran tidak valid");
  });

  it("membersihkan staging yang lebih tua dari batas", async () => {
    await storage.putStaging(STAGING, PDF, "application/pdf");
    const file = join(dataDir, "attachments", STAGING);
    const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
    await utimes(file, old, old);

    expect(await storage.sweepStaging(60 * 60 * 1000)).toBe(1);
    await expect(stat(file)).rejects.toMatchObject({ code: "ENOENT" });
  });
});
