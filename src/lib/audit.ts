import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { getSupabaseClient } from "./supabase";

export type AuthEventType =
  | "login_success"
  | "login_failed"
  | "login_blocked"
  | "order_blocked"
  | "tracking_failed"
  | "tracking_blocked";

export interface AuthEvent {
  id: string;
  created_at: string;
  event: AuthEventType;
  ip_hash: string;
  user_agent: string;
  detail: string;
}

const DATA_DIR =
  process.env.LOCAL_DATA_DIR || path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "auth-logs.json");
const LOCAL_MAX_EVENTS = 500;

let lock: Promise<unknown> = Promise.resolve();

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = lock.then(fn, fn);
  lock = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function readLocal(): Promise<AuthEvent[]> {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    return JSON.parse(raw) as AuthEvent[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    return [];
  }
}

async function writeLocal(events: AuthEvent[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(events, null, 2), "utf8");
}

/**
 * Mencatat aktivitas autentikasi. Tidak pernah melempar error agar
 * kegagalan audit tidak mengganggu proses login.
 */
export async function recordAuthEvent(
  event: AuthEventType,
  ipHash: string,
  detail: string,
  userAgent = "",
): Promise<void> {
  try {
    const supabase = getSupabaseClient();

    if (supabase) {
      const { error } = await supabase.from("auth_logs").insert({
        event,
        ip_hash: ipHash,
        detail,
        user_agent: userAgent,
      });
      if (error) {
        console.error("[audit] gagal mencatat event:", error.message);
      }
      return;
    }

    await withLock(async () => {
      const events = await readLocal();
      events.unshift({
        id: randomUUID(),
        created_at: new Date().toISOString(),
        event,
        ip_hash: ipHash,
        detail,
        user_agent: userAgent,
      });
      await writeLocal(events.slice(0, LOCAL_MAX_EVENTS));
    });
  } catch (error) {
    console.error("[audit] gagal mencatat event:", error);
  }
}

export async function listAuthEvents(limit = 10): Promise<AuthEvent[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 50);
  const supabase = getSupabaseClient();

  if (supabase) {
    const { data, error } = await supabase
      .from("auth_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(safeLimit);
    if (error) {
      console.error("[audit] gagal membaca event:", error.message);
      return [];
    }
    return (data as AuthEvent[]) ?? [];
  }

  const events = await readLocal();
  return events.slice(0, safeLimit);
}
