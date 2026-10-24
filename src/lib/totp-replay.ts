import { promises as fs } from "fs";
import path from "path";
import { getSupabaseClient } from "./supabase";

const STATE_FILE = "totp-state.json";

let lock: Promise<unknown> = Promise.resolve();

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = lock.then(fn, fn);
  lock = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function stateFile(): string {
  const dataDir =
    process.env.LOCAL_DATA_DIR || path.join(process.cwd(), ".data");
  return path.join(dataDir, STATE_FILE);
}

async function readLocalStep(): Promise<number> {
  try {
    const raw = await fs.readFile(stateFile(), "utf8");
    const parsed = JSON.parse(raw) as { lastStep?: unknown };
    return typeof parsed.lastStep === "number" ? parsed.lastStep : -1;
  } catch {
    return -1;
  }
}

async function writeLocalStep(step: number): Promise<void> {
  await fs.mkdir(path.dirname(stateFile()), { recursive: true });
  await fs.writeFile(stateFile(), JSON.stringify({ lastStep: step }), "utf8");
}

/**
 * Menandai langkah TOTP sebagai sudah dipakai. Mengembalikan false jika
 * langkah ini (atau yang lebih baru) sudah pernah dipakai.
 *
 * Di production dilakukan atomik di Postgres (`consume_totp_step`) sehingga
 * dua login paralel dengan kode yang sama hanya satu yang lolos.
 * Error infrastruktur dilempar agar pemanggil menolak login (fail-closed).
 */
export async function consumeTotpStep(step: number): Promise<boolean> {
  const supabase = getSupabaseClient();

  if (supabase) {
    const { data, error } = await supabase.rpc("consume_totp_step", {
      p_step: step,
    });
    if (error) {
      throw new Error(`consume_totp_step gagal: ${error.message}`);
    }
    return data === true;
  }

  return withLock(async () => {
    const lastStep = await readLocalStep();
    if (step <= lastStep) return false;
    await writeLocalStep(step);
    return true;
  });
}
