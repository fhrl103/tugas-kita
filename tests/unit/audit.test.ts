import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let audit: typeof import("@/lib/audit");
let dataDir: string;

beforeEach(async () => {
  vi.resetModules();
  dataDir = await mkdtemp(join(tmpdir(), "tugaskita-audit-"));
  vi.stubEnv("LOCAL_DATA_DIR", dataDir);
  vi.stubEnv("SUPABASE_URL", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  audit = await import("@/lib/audit");
});

afterEach(async () => {
  await rm(dataDir, { recursive: true, force: true });
});

describe("audit log lokal", () => {
  it("mengembalikan array kosong jika belum ada event", async () => {
    expect(await audit.listAuthEvents()).toEqual([]);
  });

  it("mencatat event dan mengembalikan yang terbaru lebih dulu", async () => {
    await audit.recordAuthEvent(
      "login_failed",
      "abc123",
      "Password salah.",
      "Vitest",
    );
    await audit.recordAuthEvent(
      "login_success",
      "abc123",
      "Login berhasil (2FA).",
      "Vitest",
    );

    const events = await audit.listAuthEvents();
    expect(events).toHaveLength(2);
    expect(events[0].event).toBe("login_success");
    expect(events[0].detail).toBe("Login berhasil (2FA).");
    expect(events[0].ip_hash).toBe("abc123");
    expect(events[0].user_agent).toBe("Vitest");
    expect(events[0].id).toBeTruthy();
    expect(events[0].created_at).toBeTruthy();
    expect(events[1].event).toBe("login_failed");
  });

  it("membatasi jumlah event yang dikembalikan", async () => {
    for (let index = 0; index < 5; index += 1) {
      await audit.recordAuthEvent(
        "order_blocked",
        "hash",
        `Event ${index}`,
        "Vitest",
      );
    }

    expect(await audit.listAuthEvents(2)).toHaveLength(2);
    expect((await audit.listAuthEvents())[0].detail).toBe("Event 4");
  });

  it("membuang event lokal yang lebih tua dari masa retensi", async () => {
    const oldTimestamp = new Date(
      Date.now() - 91 * 24 * 60 * 60 * 1000,
    ).toISOString();

    await writeFile(
      join(dataDir, "auth-logs.json"),
      JSON.stringify([
        {
          id: "event-lama",
          created_at: oldTimestamp,
          event: "login_failed",
          ip_hash: "hash",
          user_agent: "Vitest",
          detail: "Event lama",
        },
      ]),
      "utf8",
    );

    await audit.recordAuthEvent("login_success", "hash", "Event baru");

    const events = await audit.listAuthEvents();
    expect(events).toHaveLength(1);
    expect(events[0].detail).toBe("Event baru");
  });
});
