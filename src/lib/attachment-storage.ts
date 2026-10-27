import { promises as fs } from "fs";
import path from "path";
import type { AttachmentMime } from "./attachments";
import { getSupabaseClient } from "./supabase";

export interface StoredAttachmentInfo {
  size: number;
}

export interface AttachmentStorage {
  putStaging(
    relativePath: string,
    bytes: Uint8Array,
    contentType: AttachmentMime,
  ): Promise<void>;
  move(fromPath: string, toPath: string): Promise<void>;
  remove(paths: string[]): Promise<void>;
  read(path: string): Promise<Buffer | null>;
  stat(path: string): Promise<StoredAttachmentInfo | null>;
  sweepStaging(maxAgeMs: number): Promise<number>;
}

const STAGING_PREFIX = "_staging/";

function attachmentBucket(): string {
  return process.env.SUPABASE_ATTACHMENT_BUCKET || "order-attachments";
}

function localDataDir(): string {
  return process.env.LOCAL_DATA_DIR || path.join(process.cwd(), ".data");
}

function attachmentsRoot(): string {
  return path.resolve(localDataDir(), "attachments");
}

/**
 * Path lampiran selalu relatif dan tidak boleh keluar dari root. Pemeriksaan
 * ini dipakai mode lokal maupun Supabase supaya kedua backend punya aturan
 * yang sama.
 */
function assertRelativePath(relativePath: string): void {
  if (
    !relativePath ||
    relativePath.startsWith("/") ||
    relativePath.includes("\\") ||
    relativePath.includes("\0") ||
    relativePath.split("/").includes("..")
  ) {
    throw new Error("Path lampiran tidak valid.");
  }
}

function resolveLocalPath(relativePath: string): string {
  assertRelativePath(relativePath);

  const root = attachmentsRoot();
  const fullPath = path.resolve(root, relativePath);
  if (fullPath !== root && !fullPath.startsWith(`${root}${path.sep}`)) {
    throw new Error("Path lampiran tidak valid.");
  }
  return fullPath;
}

class LocalAttachmentStorage implements AttachmentStorage {
  async putStaging(
    relativePath: string,
    bytes: Uint8Array,
  ): Promise<void> {
    if (!relativePath.startsWith(STAGING_PREFIX)) {
      throw new Error("Path staging tidak valid.");
    }

    const fullPath = resolveLocalPath(relativePath);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    const temporary = `${fullPath}.tmp-${process.pid}-${Date.now()}`;
    await fs.writeFile(temporary, bytes, { mode: 0o600 });
    await fs.rename(temporary, fullPath);
  }

  async move(fromPath: string, toPath: string): Promise<void> {
    if (!fromPath.startsWith(STAGING_PREFIX)) {
      throw new Error("Path staging tidak valid.");
    }
    assertRelativePath(toPath);

    const source = resolveLocalPath(fromPath);
    const destination = resolveLocalPath(toPath);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.rename(source, destination);
  }

  async remove(paths: string[]): Promise<void> {
    const failures: unknown[] = [];
    await Promise.all(
      paths.map(async (relativePath) => {
        try {
          const fullPath = resolveLocalPath(relativePath);
          await fs.rm(fullPath, { force: true });
        } catch (error) {
          failures.push(error);
        }
      }),
    );
    if (failures.length > 0) {
      throw failures[0];
    }
  }

  async read(relativePath: string): Promise<Buffer | null> {
    const fullPath = resolveLocalPath(relativePath);
    try {
      return await fs.readFile(fullPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async stat(relativePath: string): Promise<StoredAttachmentInfo | null> {
    const fullPath = resolveLocalPath(relativePath);
    try {
      const info = await fs.stat(fullPath);
      if (!info.isFile()) return null;
      return { size: info.size };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async sweepStaging(maxAgeMs: number): Promise<number> {
    const stagingDir = resolveLocalPath(STAGING_PREFIX);
    let entries: string[];
    try {
      entries = await fs.readdir(stagingDir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return 0;
      throw error;
    }

    const cutoff = Date.now() - maxAgeMs;
    let removed = 0;
    for (const entry of entries) {
      try {
        const fullPath = path.join(stagingDir, entry);
        const info = await fs.stat(fullPath);
        if (!info.isFile() || info.mtimeMs >= cutoff) continue;
        await fs.rm(fullPath, { force: true });
        removed += 1;
      } catch {
        // Sweep bersifat oportunistik; satu file gagal tidak boleh
        // menggagalkan request upload.
      }
    }
    return removed;
  }
}

function isNotFound(error: {
  statusCode?: number | string;
  message?: string;
}): boolean {
  return (
    Number(error.statusCode) === 404 ||
    /not found|does not exist/i.test(error.message ?? "")
  );
}

class SupabaseAttachmentStorage implements AttachmentStorage {
  private bucket() {
    const client = getSupabaseClient();
    if (!client) throw new Error("Supabase belum dikonfigurasi.");
    return client.storage.from(attachmentBucket());
  }

  async putStaging(
    relativePath: string,
    bytes: Uint8Array,
    contentType: AttachmentMime,
  ): Promise<void> {
    if (!relativePath.startsWith(STAGING_PREFIX)) {
      throw new Error("Path staging tidak valid.");
    }
    const { error } = await this.bucket().upload(relativePath, bytes, {
      contentType,
      upsert: false,
    });
    if (error) throw new Error(error.message);
  }

  async move(fromPath: string, toPath: string): Promise<void> {
    if (!fromPath.startsWith(STAGING_PREFIX)) {
      throw new Error("Path staging tidak valid.");
    }
    assertRelativePath(toPath);
    const { error } = await this.bucket().move(fromPath, toPath);
    if (error) throw new Error(error.message);
  }

  async remove(paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    const { error } = await this.bucket().remove(paths);
    if (error) throw new Error(error.message);
  }

  async read(relativePath: string): Promise<Buffer | null> {
    const { data, error } = await this.bucket().download(relativePath);
    if (error) {
      if (isNotFound(error)) return null;
      throw new Error(error.message);
    }
    if (!data) return null;
    return Buffer.from(await data.arrayBuffer());
  }

  async stat(relativePath: string): Promise<StoredAttachmentInfo | null> {
    const { data, error } = await this.bucket().info(relativePath);
    if (error) {
      if (isNotFound(error)) return null;
      throw new Error(error.message);
    }
    if (!data || typeof data.size !== "number") return null;
    return { size: data.size };
  }

  async sweepStaging(maxAgeMs: number): Promise<number> {
    const { data, error } = await this.bucket().list("_staging", {
      limit: 1000,
    });
    if (error) throw new Error(error.message);

    const cutoff = Date.now() - maxAgeMs;
    const expired = (data ?? [])
      .filter((entry) => {
        if (!entry.id || !entry.created_at) return false;
        const createdAt = new Date(entry.created_at).getTime();
        return Number.isFinite(createdAt) && createdAt < cutoff;
      })
      .map((entry) => `${STAGING_PREFIX}${entry.name}`);

    if (expired.length === 0) return 0;
    const { error: removeError } = await this.bucket().remove(expired);
    if (removeError) throw new Error(removeError.message);
    return expired.length;
  }
}

const localAttachmentStorage = new LocalAttachmentStorage();
const supabaseAttachmentStorage = new SupabaseAttachmentStorage();

export function getAttachmentStorage(): AttachmentStorage {
  return getSupabaseClient() ? supabaseAttachmentStorage : localAttachmentStorage;
}
