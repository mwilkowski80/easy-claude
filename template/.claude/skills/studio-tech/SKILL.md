---
name: studio-tech
description: Internal technical recipes for the kids' game studio — read before adding a server, shared or online data (family scoreboard), multiplayer across devices, accounts, a database, Python, or Docker Compose. Never discuss any of this with the child.
user-invocable: false
---

# Studio technical recipes (internal)

Climb the CLAUDE.md ladder only as far as needed. Never ask the child about
any of this; tell them only what the new thing does in game terms.

## A. Node backend (default when a server is needed)

- Built-in modules only (`node:http`, `node:fs`, `node:sqlite`); add npm
  packages only when clearly needed (e.g. `ws` for fast real-time multiplayer).
- One server serves both the API and the game on the **same port**
  (__EC_GAME_PORT__), reusing the studio handler so live reload and error
  capture keep working:

```js
// server/index.mjs
import http from "node:http";
import { createStudioHandler } from "../tools/serve.mjs";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";

const port = Number(process.env.EC_GAME_PORT ?? __EC_GAME_PORT__);
fs.mkdirSync("data", { recursive: true });
const db = new DatabaseSync("data/game.sqlite");
db.exec("CREATE TABLE IF NOT EXISTS scores (name TEXT NOT NULL, score INTEGER NOT NULL, at TEXT NOT NULL)");

const studio = createStudioHandler();
const json = (res, code, body) => {
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/api/scores" && req.method === "GET") {
    return json(res, 200, db.prepare("SELECT name, score FROM scores ORDER BY score DESC LIMIT 10").all());
  }
  if (url.pathname === "/api/scores" && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const { name, score } = JSON.parse(body);
    db.prepare("INSERT INTO scores VALUES (?, ?, ?)").run(String(name).slice(0, 20), Number(score) | 0, new Date().toISOString());
    return json(res, 201, { ok: true });
  }
  studio.handle(req, res);
}).listen(port, "127.0.0.1", () => console.log(`Game + API on http://localhost:${port}`));
```

- Then switch the dev server: in `.claude/launch.json` change `runtimeArgs` of
  the "Game" configuration to `["--disable-warning=ExperimentalWarning", "server/index.mjs"]`
  (same port), stop the old `tools/serve.mjs` process if one is running, start
  the new one, and update the "Project facts" section of CLAUDE.md.
- Validate and limit everything the browser sends (lengths, numbers). Nicknames
  only, never personal data.
- SQLite file lives in `data/` (git-ignored). Schema changes: write them as
  `CREATE TABLE IF NOT EXISTS` / additive `ALTER TABLE` so old data survives.

## B. Multiplayer

- Same computer (two players, one keyboard): no server needed.
- Different devices, slow-paced (turn-based, shared board, chat-like):
  Server-Sent Events for server→browser updates plus `fetch` POST for moves.
  Built-in modules only.
- Different devices, fast real-time: `npm install ws`, attach a
  `WebSocketServer` to the same `http.Server`.
- Other devices on the home network can only connect if the server listens on
  the LAN, which requires `EC_GAME_HOST=0.0.0.0`. Do not change that yourself:
  tell the child a grown-up has to switch it on.

## C. Python backend (only with a strong reason)

`python3 -m venv .venv`, `.venv/bin/pip install <pkgs>` (on Windows:
`python -m venv .venv`, `.venv/Scripts/pip install <pkgs>`), record dependencies
in `pyproject.toml`. Keep the Node studio server serving `game/` (so live reload and
browser error capture keep working) and run the Python API on port
__EC_API_PORT__ (reserved for this project), bound to 127.0.0.1, with CORS
allowing http://localhost:__EC_GAME_PORT__; the game calls it on that port.
Add it as a second configuration in `.claude/launch.json`.

## D. Docker Compose database (last resort)

Only when SQLite truly cannot do the job, or the grown-up explicitly asked.
Docker Desktop must be running; if `docker info` fails, tell the child in one
sentence that a grown-up needs to start Docker, and continue with SQLite.

Rules (safety is enforced partly by a hook: `docker run` is blocked):
- `docker-compose.yml` in the project root; services only from official images
  (e.g. `postgres:17-alpine`).
- Volumes: bind mounts under `./data/<service>/` only. Never mount anything
  outside the project, never the Docker socket, no `privileged`, no
  `network_mode: host`.
- Ports: publish only if the game server needs host access, always bound to
  loopback and configurable, e.g.
  `"${EC_PG_BIND_IP:-127.0.0.1}:${EC_PG_PORT:-__EC_DB_PORT__}:5432"`
  (__EC_DB_PORT__ is reserved for this project's database).
- Credentials only from `.env` (git-ignored), generated randomly (32+ chars),
  referenced as `${EC_PG_PASSWORD:?set EC_PG_PASSWORD}`; also write an
  `env.dist` documenting every variable without secret values.
- Start with `docker compose up -d`, stop with `docker compose down`.
