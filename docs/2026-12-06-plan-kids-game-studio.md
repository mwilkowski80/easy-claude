# Plan: easy-claude — a Replit-like game studio for kids on top of Claude Code

Date: 2026-12-06 · Status: v1 implemented (see §7 for findings)

## 1. Goal

A parent creates a new game project with one command. Children (about 7–14,
Polish-speaking by default) then build browser games by *talking* with Claude
Code about the game only: idea, characters, rules, controls, levels, looks.
Claude never asks them technical questions (languages, databases, venv, ports,
Docker). It makes those decisions itself, runs the game and shows it.

No custom application is built. The kit is configuration: a project template
(CLAUDE.md, output style, skills, hooks, settings, dev-server config) plus a
small `new-game` script that stamps out a project from it.

## 2. Prerequisites / what the user must prepare

1. **macOS** (the kit's scripts are bash and use macOS defaults such as
   `/usr/bin/jq`; Linux should work but is not tested).
2. **Claude desktop app** with the **Code** tab (the most Replit-like surface:
   chat next to a built-in Browser pane that runs the game). The Claude Code CLI
   (`claude`) works too, just without the side-by-side preview.
3. **A Claude account owned by the parent.** Anthropic's consumer terms
   require users to be 18+ and forbid sharing an account. Plan sessions as
   parent-supervised.
4. **A separate macOS user account for the kids (strongly recommended).**
   Claude Code loads user-level instructions (`~/.claude/CLAUDE.md`,
   `~/.claude/rules/*.md`) in *every* project. The parent's developer rules
   (venv, env.dist, pyflakes, ports…) would leak into the kids' sessions and
   make Claude talk tech. A separate, non-admin macOS user gives a clean
   `~/.claude` and limits what a runaway session can touch.
5. **Node.js 22+** (games are JavaScript; the dev server and the optional
   built-in SQLite `node:sqlite` need it), **git** (save points), **jq**
   (hooks; ships with macOS 15+ at `/usr/bin/jq`).
6. **Optional: Docker Desktop**, running in the kids' macOS session, only if a
   game ever needs a real database server. The default tech ladder avoids it.

## 3. Design decisions

| Topic | Decision | Why |
|---|---|---|
| Surface | Claude desktop app, Code tab; CLI as fallback | Built-in Browser pane + `.claude/launch.json` dev servers = chat + live preview. VS Code has no built-in preview. |
| Persona | Project output style `Game Studio` (`keep-coding-instructions: true`) + the essentials repeated in CLAUDE.md | Output style replaces the "software engineer" tone; CLAUDE.md keeps working even if the style is not active. |
| Language | Kid-facing text in Polish (`EC_KID_LANGUAGE`), all instructions/code/identifiers in English | Matches the project-language rule: localize only user-facing content. |
| Default stack | Single-page browser game: `game/index.html` + vanilla JS + Canvas 2D, no build step | Works offline, nothing to install, easiest for Claude to keep correct. |
| Data | `localStorage` → Node backend with built-in `node:sqlite` → Docker Compose Postgres only as last resort | SQLite needs no Docker and works inside the sandbox; Compose stays possible but rare. |
| Backend | Node (`node:http`, no deps) reusing the studio dev-server handler; Python only with a strong reason, always in `.venv` | One language for game + server; no global installs. |
| Showing the game | `tools/serve.mjs`: zero-dependency static server bound to 127.0.0.1 with live reload and browser-error capture to `.studio/browser-errors.log` | Game refreshes itself after every change; Claude can read runtime errors the child hit. |
| Ports | Each project gets a unique port from `EC_PORT_RANGE_START..END` (default 41000–41999), checked for collisions at creation; server fails fast with a clear message on conflict | Several games can run at once; no clash with the parent's dev stacks. |
| Save points | Claude commits after each working change with a short kid-language message; a `Stop` hook autosaves anything left; `/cofnij` restores an earlier save point non-destructively (new commit) | Children break things; undo must be one sentence away and never lose history. |
| Permissions | `acceptEdits` + Bash sandbox (auto-allow sandboxed commands, no unsandboxed escape hatch) + small allowlist + deny list + `PreToolUse` guard hook | A child cannot judge permission prompts, so the setup must avoid them without granting blanket access. Hooks and sandbox are the only *enforced* layers. |
| Docker | Only `docker compose` (excluded from the sandbox, allow-listed); `docker run` blocked by the guard hook; compose volumes restricted to `./data` by instruction | Keeps the requested "Claude sets up a DB via Compose" path while limiting the escape surface. |

## 4. Files

Kit (`easy-claude/`):

```
README.md                    parent-facing quick start
env.dist                     documented EC_* configuration
bin/new-game                 creates a game project from template/
template/                    copied into every new game project
  CLAUDE.md                  tech policy + project facts (+ @docs/GAME_CARD.md)
  .gitignore
  .claude/settings.json      output style, permissions, sandbox, hooks, attribution
  .claude/launch.json        desktop-app dev server ("Game")
  .claude/output-styles/game-studio.md
  .claude/hooks/guard-bash.sh     PreToolUse(Bash) deny rules
  .claude/hooks/autosave.sh       Stop: commit leftovers as "Autozapis"
  .claude/hooks/session-start.sh  SessionStart: recent save points, game URL
  .claude/skills/nowa-gra/        kickoff: 1–3 game questions → game card → first playable
  .claude/skills/pokaz/           start/restart and show the game
  .claude/skills/cofnij/          list save points, restore one
  .claude/skills/studio-tech/     internal recipes: backend, SQLite, Compose, multiplayer
  docs/GAME_CARD.md          the game's design card, kept up to date by Claude
  game/index.html            starter page
  tools/serve.mjs            dev server (static + live reload + error capture)
tests/run-tests.sh           automated checks for the kit
```

Template placeholders (`__EC_PROJECT_NAME__`, `__EC_GAME_PORT__`, …) are
replaced by `new-game` via `perl` with values passed through environment
variables (no escaping problems with arbitrary names).

## 5. Safety model and residual risks

- Enforced: sandbox (writes limited to the project, network limited to package
  registries), deny rules, guard hook (sudo, git push, `curl | sh`, `docker run`,
  ssh/scp, keychain access, shell-profile edits, launchctl/crontab, recursive
  deletes outside the project).
- Advisory: persona, "never ask tech questions", content rules, Compose volume
  policy. Claude may occasionally drift; tune the prompts after real sessions.
- Residual: `docker compose` runs outside the sandbox (a compose file could
  mount host paths); the guard hook cannot parse every shell trick. Mitigation:
  separate non-admin macOS user; Docker Desktop only started when needed.
- Content: age-appropriate content and "no personal data" rules in the output
  style and CLAUDE.md; the child's conversations still go to Anthropic under
  the parent's account.

## 6. Verification plan

1. `tests/run-tests.sh`: project creation, placeholder rendering, JSON
   validity, unique ports, duplicate/invalid names rejected, guard hook
   allow/deny cases, autosave commit, session-start output, dev server (index,
   live-reload injection, health, path traversal blocked, error capture,
   port-in-use message).
2. Browser check (Playwright): starter page renders; editing `game/index.html`
   triggers live reload; a thrown error lands in `.studio/browser-errors.log`.
3. End-to-end: headless `claude -p --setting-sources project,local` in a fresh
   project (so the parent's global rules do not leak) with a child-style Polish
   prompt; check that the reply is Polish, game-only, asks no technical
   questions, builds a game, and makes a save point; then open the game in the
   browser and check it renders without console errors.
4. Manual (parent): open a project in the desktop app's Code tab, confirm the
   Browser pane shows the game and no permission prompts appear in a normal
   session.

## 7. Findings during implementation (v1)

- **Workspace trust gates the allow-list.** Until the folder is trusted
  (interactive trust prompt), Claude Code ignores `permissions.allow` from the
  project settings. The parent must open each new project once and accept.
- **`fs.watch` fails inside the macOS sandbox** (`EMFILE` on the first change),
  which crashed the dev server when Claude started it. `serve.mjs` now detects
  changes by polling the small `game/` tree every 400 ms.
- **Claude Code's own shell analysis requires approval for some commands even
  in the sandbox** (redirects to `$VAR` paths, heredocs with braces/quotes).
  With nobody to approve, they are denied. CLAUDE.md now asks for plain
  commands, file writes via Edit/Write, and `run_in_background` for the server.
- **HTML comments are stripped from imported memory files**, so the "empty
  game card" marker is plain text (`EC:EMPTY: …`), not a comment.
- The `attribution: {"commit": "", "pr": ""}` setting removes co-author lines
  from Claude's commits (verified in the save-point history).
- `--setting-sources project,local` keeps user-level rules out of a session
  (verified), which is how the end-to-end tests simulate a clean kid account.
- `open <url>` is blocked by the sandbox (LaunchServices), so in the CLI
  Claude hands the child a link; the desktop app shows the game in its pane.
- Claude narrated intermediate steps in English ("Now the star helper…").
  The output style now forbids step narration, since the child reads
  everything in the chat.

## 8. Out of scope for v1 / ideas for later

- One-command kid-account setup (`install-kid-profile`) and managed settings.
- Packaging as a Claude Code plugin (plugins cannot ship CLAUDE.md or
  permission settings, so the template stays the primary vehicle).
- Sharing a finished game (static export / itch.io).
- Sound/asset generation helpers; per-child profiles; other kid languages for
  the starter page beyond Polish/English.
