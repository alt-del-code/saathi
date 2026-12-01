// Saathi server: serves the web app and a small JSON API.
// The browser does speech (Web Speech API); this server does the thinking.
// With ANTHROPIC_API_KEY set it uses Claude. Without it, it runs rule-based demo mode.
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as ai from "./ai.js";
import { clientKey } from "./client-key.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(here, "..", "public");
const PORT = Number(process.env.PORT || 3000);
const MAX_BODY = 64 * 1024;
// Optional local voice service (voice/server.py: Whisper ears + MMS voice). Off if unreachable.
const VOICE_URL = (process.env.VOICE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const MAX_AUDIO = 10 * 1024 * 1024;
const LANGS = ["ta", "kn", "te", "hi", "en"];

async function voiceHealth() {
  try {
    const r = await fetch(`${VOICE_URL}/health`, { signal: AbortSignal.timeout(1500) });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error("Body too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

/** Forward speech to the local voice service (same-origin for the browser, no CORS). */
async function voiceProxy(req, res, url, kind) {
  const lang = url.searchParams.get("lang");
  if (!LANGS.includes(lang)) return send(res, 400, { error: "Unsupported language" });
  try {
    const body = await readRaw(req, kind === "stt" ? MAX_AUDIO : MAX_BODY);
    const r = await fetch(`${VOICE_URL}/${kind}?lang=${lang}`, {
      method: "POST",
      headers: { "Content-Type": req.headers["content-type"] || "application/octet-stream" },
      body,
      signal: AbortSignal.timeout(kind === "stt" ? 45_000 : 30_000),
    });
    const buf = Buffer.from(await r.arrayBuffer());
    res.writeHead(r.status, { "Content-Type": r.headers.get("content-type") || "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    res.end(buf);
  } catch (err) {
    send(res, err.status || 502, { error: err.status ? err.message : "Local voice service is not running" });
  }
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
};

const routes = {
  "POST /api/intake": ai.intakeTurn,
  "POST /api/summary": ai.summarise,
  "POST /api/translate": ai.translate,
  "POST /api/careplan": ai.carePlan,
  "POST /api/ask": ai.askAboutPlan,
};

function send(res, status, body, headers = {}) {
  const isJson = typeof body !== "string" && !Buffer.isBuffer(body);
  res.writeHead(status, {
    "Content-Type": isJson ? MIME[".json"] : headers["Content-Type"] || "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...headers,
  });
  res.end(isJson ? JSON.stringify(body) : body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error("Body too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {});
      } catch {
        reject(Object.assign(new Error("Invalid JSON"), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

async function serveStatic(req, res, pathname) {
  let rel;
  try {
    rel = pathname === "/" ? "index.html" : decodeURIComponent(pathname).replace(/^\/+/, "");
  } catch {
    return send(res, 400, "Bad request"); // malformed %-escape: must not crash the process
  }
  const file = path.resolve(PUBLIC_DIR, rel);
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return send(res, 403, "Forbidden");
  try {
    const data = await fs.readFile(file);
    const type = MIME[path.extname(file).toLowerCase()] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-cache" });
    res.end(data);
  } catch {
    send(res, 404, "Not found");
  }
}

// The API has no login (it's a demo), so with a key set it could be used as a free Claude proxy.
// A per-client budget keeps one visitor from running up the bill. A full visit uses ~30 calls.
const RATE_LIMIT = Number(process.env.RATE_LIMIT_PER_MIN) || 120;
const GLOBAL_LIMIT = Number(process.env.RATE_LIMIT_GLOBAL_PER_MIN) || RATE_LIMIT * 10; // all clients together
const hits = new Map(); // client -> { start, n }
const allClients = { start: Date.now(), n: 0 };

function rateLimited(req) {
  const t = Date.now();
  // Per-client limit first: a request refused here never touches the shared budget,
  // so one flooding client can't use up everyone else's allowance.
  const key = clientKey(req.socket.remoteAddress);
  let h = hits.get(key);
  if (!h || t - h.start > 60_000) {
    // Drop only expired windows, never live ones, so flooding the table can't reset anyone's count.
    if (hits.size > 5000) for (const [k, v] of hits) if (t - v.start > 60_000) hits.delete(k);
    h = { start: t, n: 0 };
    hits.set(key, h);
  }
  if (++h.n > RATE_LIMIT) return true;
  // Then a cap across all clients, so many addresses can't add up to an unbounded Claude bill.
  if (t - allClients.start > 60_000) Object.assign(allClients, { start: t, n: 0 });
  return ++allClients.n > GLOBAL_LIMIT;
}

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url, "http://localhost");
  } catch {
    return send(res, 400, "Bad request");
  }
  const key = `${req.method} ${url.pathname}`;

  if (key === "GET /api/status") return send(res, 200, { ...ai.status(), voice: await voiceHealth() });
  if (key === "GET /api/voice") return send(res, 200, (await voiceHealth()) || { stt: null, tts: [] });
  if (key === "POST /api/stt" || key === "POST /api/tts") {
    if (rateLimited(req)) return send(res, 429, { error: "Too many requests. Please wait a minute." });
    return voiceProxy(req, res, url, key === "POST /api/stt" ? "stt" : "tts");
  }
  if (key === "GET /healthz") return send(res, 200, { ok: true });

  const handler = routes[key];
  if (handler) {
    if (rateLimited(req)) return send(res, 429, { error: "Too many requests. Please wait a minute." });
    try {
      const body = await readJson(req);
      const started = Date.now();
      const result = await handler(body);
      console.log(`${key} ${result.source || ""} ${Date.now() - started}ms`);
      return send(res, 200, result);
    } catch (err) {
      console.error(`${key} failed:`, err.message);
      return send(res, err.status || 500, { error: err.message || "Server error" });
    }
  }

  if (req.method === "GET" || req.method === "HEAD") return serveStatic(req, res, url.pathname);
  send(res, 405, "Method not allowed");
});

server.listen(PORT, "0.0.0.0", () => {
  const s = ai.status();
  console.log(`Saathi running on http://localhost:${PORT}`);
  console.log(s.mode === "claude" ? `AI: Claude (${s.model})` : "AI: key not set, running demo mode (rule-based)");
});

for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => server.close(() => process.exit(0)));
