# easy-claude — a kids' game studio on Claude Code

A Replit-like setup for children, built only from Claude Code configuration.
A parent creates a game project with one command; the kids then make browser
games by **talking about the game** (idea, characters, rules, controls). Claude
never asks them technical questions: it picks the technology itself, runs the
game, shows it next to the chat, saves every working version, and can go back
to any of them.

Design and rationale: [docs/2026-12-06-plan-kids-game-studio.md](docs/2026-12-06-plan-kids-game-studio.md).

## Prerequisites (one-time, for the parent)

1. **macOS** with the **Claude desktop app** (Code tab). The `claude` CLI also
   works, without the side-by-side preview.
2. **Your Claude account.** Anthropic's consumer terms require users to be 18+
   and do not allow sharing accounts. Treat sessions as parent-supervised.
3. **A separate, non-admin macOS user for the kids (strongly recommended).**
   Your own `~/.claude/CLAUDE.md` and `~/.claude/rules/*.md` load in every
   project. Developer rules (venv, env files, ports, …) would make Claude talk
   tech with the kids. `bin/new-game` warns when it finds such files.
   Sign in to the Claude desktop app in that account.
4. **Node.js 22+**, **git** and **jq** (macOS 15+ ships `/usr/bin/jq`).
   Example: `brew install node` and `xcode-select --install`.
5. Optional: **Docker Desktop**, only if a game ever needs a database server.
   Games use browser storage or SQLite by default.

### Windows

The kit also runs on Windows 10/11, in **Git Bash** (comes with Git for
Windows; Claude Code uses it too). One-time setup in PowerShell:

```powershell
winget install --id Git.Git -e
winget install --id OpenJS.NodeJS.LTS -e
winget install --id jqlang.jq -e
```

If winget fails, use the installers from git-scm.com and nodejs.org, and put
`jq.exe` (`jq-windows-amd64.exe` from github.com/jqlang/jq/releases, renamed)
in a folder on your `PATH`. Then create games from Git Bash, or from
PowerShell:

```powershell
& "C:\Program Files\Git\bin\bash.exe" -l bin/new-game "Kosmiczny Kot"
```

Games go to `%USERPROFILE%\Gry` by default.

**Important difference: no sandbox on native Windows.** Claude Code's sandbox
runs only on macOS, Linux and WSL2. On native Windows, shell commands are not
limited to the game folder or to package registries. The permission rules and
the studio's guard hook (which also blocks PowerShell/cmd, registry, scheduled
tasks, winget and deletes by drive letter) still apply, but they are
pattern-based. So on Windows:

- a **separate, non-admin Windows user** for the kids matters even more;
- for the full sandbox, run Claude Code inside **WSL2** and create the games
  there (the macOS/Linux instructions apply).

## Create a game

```bash
bin/new-game "Kosmiczny Kot"
```

This creates `~/Gry/kosmiczny-kot` (configurable, see [env.dist](env.dist)):
the studio instructions, safety settings, a dev server with its own port, a
starter page, and the first save point.

Then:

1. Open the folder in the **Claude desktop app → Code** (or `cd` there and run
   `claude`).
2. **Accept the "trust this folder" prompt once, yourself.** Until a folder is
   trusted, Claude Code ignores the project's allow-list, so more actions would
   end in permission prompts.
3. Hand over the keyboard. The child just types, e.g. *"cześć! chcę zrobić grę
   o kocie, który łapie rybki"*. Shortcuts they can use: `/nowa-gra` (start a
   new game), `/pokaz` (show the game), `/cofnij` (undo).

## What happens in a game project

| Piece | What it does |
|---|---|
| `CLAUDE.md` | Rules for Claude: speak Polish with a child, never ask tech questions, the default tech choices (browser game in plain JS → localStorage → Node + SQLite → Docker Compose as a last resort), the work loop (small steps, check, save point). |
| Output style "Game Studio" | Kid-friendly persona: short replies, one question at a time with numbered options, never shows code or errors, child-safe content. |
| Skills | `nowa-gra` (1–3 game questions → game card → first playable version), `pokaz` (start and show the game), `cofnij` (go back to a save point, keeping history), `studio-tech` (internal recipes for servers, databases, multiplayer). |
| `tools/serve.mjs` | Zero-dependency dev server on 127.0.0.1 with live reload; errors the child hits in the browser go to `.studio/browser-errors.log` for Claude to fix. |
| `.claude/launch.json` | The "Game" dev server for the desktop app's Browser pane. |
| Hooks | `SessionStart`: tells Claude where the game stands. `PreToolUse`: blocks risky shell commands. `Stop`: autosaves leftovers as a save point. |
| `.claude/settings.json` | `acceptEdits` mode, Bash sandbox (writes only inside the project; network only to npm/PyPI), allow and deny lists, Polish as the response language, no co-author lines in save points. |
| `docs/GAME_CARD.md` | The game's design card in the child's words, always loaded for Claude. |

## Safety: what is enforced and what is not

- **Enforced:**
  - the sandbox (file writes and network),
  - the deny rules,
  - the guard hook (sudo, git push, piping downloads into a shell,
    `docker run`, ssh, keychain, shell profiles, system settings, global
    installs, deletes outside the project, edits to the studio's own safety
    files).
- **Instructions only:** the persona, "no tech questions", content rules. Claude
  may occasionally drift; adjust `CLAUDE.md` or the output style if it does.
- **Residual risks:**
  - `docker compose` runs outside the sandbox.
  - Pattern-based guards can be bypassed by unusual shell tricks.
  - Conversations go to Anthropic under your account.

  - On native Windows there is no sandbox at all (see "Windows" above).

  A separate non-admin macOS (or Windows) user is the main mitigation.

## Troubleshooting

- **Claude talks about code or asks technical questions.** Check whether
  user-level instructions are loaded (`/memory` in Claude Code). Use the kids'
  macOS user.
- **Permission prompts appear.** Make sure you accepted the trust prompt for
  the folder. Some actions (a new internet domain, complex shell commands)
  always ask; tell the kids to come get you.
- **"Port … is already in use".** Another program holds the game's port.
  Close it, or set `EC_GAME_PORT` and update `.claude/launch.json`.
- **The game does not appear.** Ask Claude to show the game (`/pokaz`). In the
  desktop app the "Game" dev server shows in the Browser pane.

## Development

```bash
tests/run-tests.sh     # creates throwaway projects in a temp folder; no network, no Claude calls
```

```
bin/new-game           project generator (bash)
template/              everything copied into a new game project
tests/run-tests.sh     automated checks
env.dist               configuration reference (copy to .env)
docs/                  plan and investigation reports
```
