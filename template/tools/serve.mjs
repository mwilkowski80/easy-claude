#!/usr/bin/env node
// Kids game studio dev server.
//
// Serves the game/ folder on 127.0.0.1 with:
//   - live reload: the page refreshes itself whenever a file in game/ changes,
//   - browser error capture: errors the player hits are appended to
//     .studio/browser-errors.log so Claude can read and fix them.
//
// Zero dependencies (Node 18+). Run:  node tools/serve.mjs
// Configuration (environment variables):
//   EC_GAME_PORT  port to listen on (default: this project's port, see below)
//   EC_GAME_HOST  interface to bind (default: 127.0.0.1 — never exposed to the network)
//
// A game backend can reuse the static + live-reload + error-capture part:
//   import { createStudioHandler } from "../tools/serve.mjs";
//   const studio = createStudioHandler();
//   http.createServer((req, res) => { if (!handleApi(req, res)) studio.handle(req, res); });

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PROJECT_NAME = "__EC_PROJECT_NAME__";
const DEFAULT_PORT = Number("__EC_GAME_PORT__");
const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STUDIO_PREFIX = "/__studio/";
const MAX_ERROR_BODY_BYTES = 16 * 1024;
const MAX_LOG_BYTES = 512 * 1024;
const POLL_INTERVAL_MS = 400;
const DEFAULT_FAVICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">🎮</text></svg>';

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".wasm": "application/wasm",
};

// Injected into every HTML page: live reload + error reporting.
// Reporting must never break the game, hence the guarded calls.
const CLIENT_SCRIPT = `(() => {
  const report = (data) => {
    try {
      fetch("${STUDIO_PREFIX}error", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, page: location.pathname }),
        keepalive: true,
      }).catch(() => {});
    } catch (_) {}
  };
  window.addEventListener("error", (e) => {
    const t = e.target;
    if (t && t !== window && (t.src || t.href)) {
      report({ kind: "resource", message: "Failed to load " + (t.src || t.href) });
      return;
    }
    report({ kind: "error", message: e.message, source: e.filename, line: e.lineno, col: e.colno,
             stack: e.error && e.error.stack });
  }, true);
  window.addEventListener("unhandledrejection", (e) => {
    const r = e.reason;
    report({ kind: "unhandledrejection", message: String((r && r.message) || r), stack: r && r.stack });
  });
  const origError = console.error.bind(console);
  console.error = (...args) => {
    origError(...args);
    report({ kind: "console.error", message: args.map((a) => (a && a.stack) || String(a)).join(" ") });
  };
  let serverId = null;
  const events = new EventSource("${STUDIO_PREFIX}events");
  events.addEventListener("hello", (e) => {
    if (serverId !== null && serverId !== e.data) location.reload();
    serverId = e.data;
  });
  events.addEventListener("reload", () => location.reload());
})();
`;

function log(level, message) {
  process.stdout.write(`${new Date().toISOString()}:${level}:serve:${message}\n`);
}

/** Cheap fingerprint of a folder tree: every file's path, mtime and size. */
function snapshotTree(dir) {
  const parts = [];
  const walk = (current) => {
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch (e) {
      if (e.code === "ENOENT") return; // removed while scanning
      throw e;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const st = fs.statSync(full, { throwIfNoEntry: false });
        if (st) parts.push(`${full}:${st.mtimeMs}:${st.size}`);
      }
    }
  };
  walk(dir);
  return parts.sort().join("|");
}

function injectClient(html) {
  const tag = `<script src="${STUDIO_PREFIX}client.js"></script>`;
  const idx = html.search(/<\/body>/i);
  return idx === -1 ? html + tag : html.slice(0, idx) + tag + html.slice(idx);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error(`request body larger than ${limit} bytes`));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function formatError(data) {
  const where = data.source ? ` at ${data.source}:${data.line ?? "?"}:${data.col ?? "?"}` : "";
  const stack = data.stack ? `\n    ${String(data.stack).split("\n").join("\n    ")}` : "";
  return `${new Date().toISOString()} [${data.kind || "error"}] ${data.message || "(no message)"}${where} (page ${data.page || "?"})${stack}\n`;
}

/**
 * Creates the studio request handler: static files from gameDir with live
 * reload and error capture. Starts watching gameDir for changes.
 */
export function createStudioHandler({
  root = PROJECT_ROOT,
  gameDir = path.join(root, "game"),
  errorLog = path.join(root, ".studio", "browser-errors.log"),
} = {}) {
  const serverId = String(Date.now());
  const clients = new Set();
  const gameRoot = path.resolve(gameDir);
  let reloadTimer = null;

  const broadcast = (event, data = "") => {
    for (const res of clients) res.write(`event: ${event}\ndata: ${data}\n\n`);
  };

  // Change detection by polling: fs.watch is unreliable inside the Claude Code
  // sandbox on macOS (EMFILE), and a game folder is small enough to scan.
  let lastSnapshot = snapshotTree(gameRoot);
  const watcher = setInterval(() => {
    let current;
    try {
      current = snapshotTree(gameRoot);
    } catch (e) {
      log("WARNING", `${e.name}: ${e.message} (skipping this change check)`);
      return;
    }
    if (current === lastSnapshot) return;
    lastSnapshot = current;
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => broadcast("reload", String(Date.now())), 150);
  }, POLL_INTERVAL_MS);

  const keepAlive = setInterval(() => {
    for (const res of clients) res.write(": keep-alive\n\n");
  }, 25000);

  function appendError(line) {
    fs.mkdirSync(path.dirname(errorLog), { recursive: true });
    if (fs.existsSync(errorLog) && fs.statSync(errorLog).size > MAX_LOG_BYTES) {
      fs.renameSync(errorLog, errorLog + ".old");
    }
    fs.appendFileSync(errorLog, line);
  }

  async function handleStudio(req, res, route) {
    if (route === "health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, project: PROJECT_NAME }));
    } else if (route === "client.js") {
      res.writeHead(200, { "Content-Type": MIME_TYPES[".js"], "Cache-Control": "no-store" });
      res.end(CLIENT_SCRIPT);
    } else if (route === "events") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-store",
        Connection: "keep-alive",
      });
      res.write(`event: hello\ndata: ${serverId}\n\n`);
      clients.add(res);
      req.on("close", () => clients.delete(res));
    } else if (route === "error" && req.method === "POST") {
      let data;
      try {
        data = JSON.parse(await readBody(req, MAX_ERROR_BODY_BYTES));
      } catch (e) {
        log("WARNING", `${e.name}: ${e.message} (ignored malformed error report)`);
        res.writeHead(400).end();
        return;
      }
      const line = formatError(data);
      appendError(line);
      log("WARNING", `browser ${line.trim().split("\n")[0]}`);
      res.writeHead(204).end();
    } else {
      res.writeHead(404).end();
    }
  }

  function handleStatic(req, res, urlPath) {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    let filePath = path.resolve(gameRoot, "." + urlPath);
    if (filePath !== gameRoot && !filePath.startsWith(gameRoot + path.sep)) {
      res.writeHead(403).end("Forbidden");
      return;
    }
    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, "index.html");
    }
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      if (urlPath === "/favicon.ico") {
        // Default icon, so browsers do not log a 404 for every game without one.
        res.writeHead(200, { "Content-Type": MIME_TYPES[".svg"], "Cache-Control": "no-store" });
        res.end(DEFAULT_FAVICON);
        return;
      }
      res.writeHead(404, { "Content-Type": MIME_TYPES[".txt"] }).end(`Not found: ${urlPath}`);
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const type = MIME_TYPES[ext] || "application/octet-stream";
    let body = fs.readFileSync(filePath);
    if (ext === ".html" || ext === ".htm") body = Buffer.from(injectClient(body.toString("utf8")));
    res.writeHead(200, { "Content-Type": type, "Content-Length": body.length, "Cache-Control": "no-store" });
    res.end(req.method === "HEAD" ? undefined : body);
  }

  function handle(req, res) {
    let urlPath;
    try {
      urlPath = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    } catch (e) {
      res.writeHead(400).end(`${e.name}: ${e.message}`);
      return;
    }
    if (urlPath.startsWith(STUDIO_PREFIX)) {
      handleStudio(req, res, urlPath.slice(STUDIO_PREFIX.length)).catch((e) => {
        log("ERROR", `${e.name}: ${e.message}`);
        if (!res.headersSent) res.writeHead(500);
        res.end();
      });
      return;
    }
    handleStatic(req, res, urlPath);
  }

  function close() {
    clearInterval(watcher);
    clearInterval(keepAlive);
    clearTimeout(reloadTimer);
    for (const res of clients) res.end();
    clients.clear();
  }

  return { handle, close };
}

function parsePort(raw) {
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error(`EC_GAME_PORT must be an integer between 1024 and 65535, got "${raw}"`);
  }
  return port;
}

function main() {
  const port = parsePort(process.env.EC_GAME_PORT ?? DEFAULT_PORT);
  const host = process.env.EC_GAME_HOST || "127.0.0.1";
  const studio = createStudioHandler();
  const server = http.createServer((req, res) => studio.handle(req, res));

  server.on("error", (e) => {
    if (e.code === "EADDRINUSE") {
      log("ERROR", `Port ${port} is already in use. If this game's server is already running, ` +
        `just open http://localhost:${port}. Otherwise set EC_GAME_PORT to a free port ` +
        `(and update the port in .claude/launch.json).`);
    } else {
      log("ERROR", `${e.name}: ${e.message}`);
    }
    studio.close();
    process.exit(1);
  });

  server.listen(port, host, () => {
    log("INFO", `"${PROJECT_NAME}" is running at http://localhost:${port} (serving game/, live reload on)`);
  });

  const shutdown = () => {
    studio.close();
    server.close(() => process.exit(0));
    server.closeAllConnections();
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}
