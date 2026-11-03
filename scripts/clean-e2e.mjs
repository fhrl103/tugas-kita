import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

for (const port of [3100, 3101, 3102]) {
  const dir = join(tmpdir(), `tugaskita-e2e-${port}`);
  await rm(dir, { recursive: true, force: true });
  console.log(`Membersihkan data E2E: ${dir}`);
}

const telegramStubFile = join(tmpdir(), "tugaskita-e2e-telegram.jsonl");
await rm(telegramStubFile, { force: true });
console.log(`Membersihkan catatan stub Telegram: ${telegramStubFile}`);
