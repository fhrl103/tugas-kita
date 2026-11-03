// Server stub Telegram untuk E2E. Menerima POST /bot<token>/sendMessage,
// mencatat body JSON-nya satu baris per request, lalu membalas seperti API
// Telegram. Token tidak ikut dicatat supaya file sementara ini tidak memuat
// kredensial.

import { createServer } from "node:http";
import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const port = Number(process.env.TELEGRAM_STUB_PORT || 3199);
const file =
  process.env.TELEGRAM_STUB_FILE ||
  join(tmpdir(), "tugaskita-e2e-telegram.jsonl");

await mkdir(dirname(file), { recursive: true });
await writeFile(file, "");

const MAX_BODY_BYTES = 1024 * 1024;

const server = createServer(async (req, res) => {
  try {
    if (req.method === "GET" && req.url === "/health") {
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("ok");
      return;
    }

    if (req.method !== "POST") {
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: false, description: "Not found" }));
      return;
    }

    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > MAX_BODY_BYTES) {
        res.writeHead(413, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: false, description: "Too large" }));
        return;
      }
    }

    let body = null;
    try {
      body = JSON.parse(raw);
    } catch {
      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: false, description: "Invalid JSON" }));
      return;
    }

    await appendFile(
      file,
      `${JSON.stringify({ at: new Date().toISOString(), body })}\n`,
    );

    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, result: { message_id: 1 } }));
  } catch (error) {
    console.error("[telegram-stub]", error);
    if (!res.headersSent) {
      res.writeHead(500, { "content-type": "application/json" });
    }
    res.end(JSON.stringify({ ok: false, description: "Stub error" }));
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Telegram stub listening on http://127.0.0.1:${port} (${file})`);
});
