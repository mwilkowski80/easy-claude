# Security scan: Claude-Code-Game-Studios (static review before download)

- **Date of scan:** 2026-12-06
- **Repository:** https://github.com/Donchitos/Claude-Code-Game-Studios (MIT)
- **Pinned commit:** `abc0de79d6ceb0b5d7aa693945849b3937afbe6a` (branch `main`, 2026-11-09, "Release 1.3.0 — make me a game"; tag `v1.3.0` points to the same commit)
- **Tarball SHA-256 (GitHub API tarball of that commit):** `ab12c7270715885d45020c30cf62cf7770729cd030440fae01e917bd03cbbca5`
- **Verdict:** **SAFE WITH CAVEATS.** No malicious code, no data exfiltration, no hidden instructions found. The caveats are about how much the framework pre-approves while some of its skills run, plus one default-on daily update check to GitHub. Details below.

---

## 1. Scope and method

This was a **static** review. Nothing from the repository was executed: no `npm`/`pip` install, no repo scripts, no Claude Code session in the folder, no `git clone` before the verdict.

1. Pinned the default-branch head commit through the GitHub API, then downloaded the tarball of exactly that commit into a quarantine folder.
2. Before extracting, listed the archive (`tar -tzvf`). It has 968 entries, all regular files (794) or directories (174). There are no absolute paths, no `..` traversal, no symlinks, hardlinks or device files, and one top-level folder. One file has the executable bit: `.claude/scripts/one-shot-check.sh`.
3. Read in full every hook script that `.claude/settings.json` wires up, plus every script those hooks source or call: `yaml-helper.sh`, `update-check.sh`, `hook-input.sh`, `read-guard.sh`, `write-guard.sh`, `registry.sh`, `bug-stats.sh`, and `statusline.sh`. They were read as code with comment lines removed. Comments do not execute; heredocs were checked separately.
4. Ran grep sweeps over all 794 files for:
   - network tools (`curl`, `wget`, `nc`, `ssh`, `scp`, `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`) and every URL;
   - `eval`, `base64`, `child_process` and other obfuscation;
   - writes outside the project (`$HOME`, `~/.ssh`, `~/.aws`, shell rc files, `LaunchAgents`, `crontab`, `~/.claude`, `~/.config`, Keychain);
   - git config changes (`core.hooksPath`, `credential.helper`, remotes, push);
   - `rm -rf`, `sudo`, `chmod`.
   Every hit was read in context.
5. Prompt-injection review:
   - Read in full: `CLAUDE.md` and the three files it imports, `/start`, and `/prototype`.
   - Checked the frontmatter (`allowed-tools`, `disable-model-invocation`, agent `tools`/`permissionMode`/`hooks`/`mcpServers`) of all 78 skills and 49 agents.
   - Checked every `` !`command` `` line (shell commands Claude Code runs when a skill loads).
   - Searched every `.md` file for injection phrasing ("ignore previous instructions", "without asking", "do not tell the user", permission-bypass flags, plugin/MCP/marketplace installs, edits to `~/.claude`).
   - Extracted every HTML comment in Markdown.
6. Scanned every file for hidden Unicode at the byte level: zero-width U+200B–U+200F, bidi controls U+202A–U+202E and U+2066–U+2069, U+2060–U+2064, soft hyphen, BOM mid-file, tag characters U+E0000–U+E007F. Also scanned for long base64-like or hex blobs and very long lines.
7. Git-level and manifest check: `.gitattributes`, `.gitmodules`, git hooks, LFS, `package.json`/lockfiles, binaries.
8. Provenance through the GitHub API: owner, contributors, recent commits, releases, issues, look-alike repositories.
9. Confirmed one Claude Code behaviour against the official docs (https://code.claude.com/docs/en/skills): a skill's `allowed-tools` lets Claude use those tools **without a permission prompt** once the skill is invoked. The grant lasts until the user's next message. Claude Code applies it to project skills even in folders that were never trusted.

**Limits.**
- Engine reference docs, design templates and the `studio-tests/` QA specs (about 600 Markdown files) were covered by the pattern sweeps above, not read line by line.
- The roughly 40 helper scripts that hooks do not run were swept for side effects and network access, and the risky ones were read: `vendor-three.sh`, `references-save.sh`, `one-shot-share.sh`, `page-shot.sh` (browser launch), `project-coherence.sh` (engine probe), and `md-section.sh` (mode dispatch). The rest of that set was not read line by line.

## 2. Provenance

| Item | Finding |
|---|---|
| Original or fork | Original. `fork: false`, no parent, created by the owner on 2026-02-12. The most-starred look-alike (`pixel-cellar/...`) has 400 stars against 42,206 here. |
| Owner | `Donchitos`, a personal account created 2023-11-07. It has 1 public repo (this one) and 424 followers. No bio or company. |
| Contributors | One: `Donchitos`, 44 commits. No outside contributors have code in the tree. |
| Last ~60 days | Three release commits, all by the owner: 1.1.3 (2026-10-08), 1.2.0 (2026-10-19), 1.3.0 (2026-11-09). Each is one squashed commit co-authored by Claude. Commits are **unsigned**. |
| Recent changes to the risky surface | The 1.2.0 → 1.3.0 diff touches several hooks (mostly `yaml-helper.sh`, `session-start.sh`, `validate-commit.sh`) and adds web templates. Spot-checked patches (`update-check.sh`: version string only; `notify.sh`: output reordering) are benign. `settings.json` shows a 0-line change. |
| Issues | 97 open. Searches for security, malware, virus, exfiltrate, telemetry, suspicious and backdoor found no reports of malicious behaviour. |
| Security posture | Has a `SECURITY.md` with private reporting. The CHANGELOG has "Security" sections in which earlier over-broad permissions were narrowed (for example, a bare `Bash` in 34 skills' `allowed-tools` was replaced with named commands). |

Assessment: a single-maintainer project with a coherent history and no signs of takeover or of a newcomer adding network code. The main provenance risk is concentration: one account controls everything, and commits are unsigned.

## 3. What runs automatically when you open Claude Code in this folder

After you accept the workspace trust dialog, `.claude/settings.json` registers these hook commands. Each command uses a bash/PowerShell polyglot: `` echo `# <#` >/dev/null; bash "$CLAUDE_PROJECT_DIR/.claude/hooks/X.sh"; exit $? #> ; ... ``. On macOS it simply runs the bash script. Under PowerShell (Windows without Git Bash) the bash part is a block comment and only an informational `echo` runs.

| Trigger | Script | What it does, in plain words | Network | Writes outside project |
|---|---|---|---|---|
| Session start | `session-start.sh` | Prints the branch, the last 5 commit subjects, the review mode, YAML schema errors in `project.yaml` (via Python), the stage, sprint and milestone, open bug count, TODO/FIXME counts, an engine-reference mismatch warning, and a preview of `production/session-state/active.md`. It sources `update-check.sh`, which reads a cache file and, **at most once a day**, starts a detached background job that asks GitHub for the latest release. | **Yes**, background and at most daily: one `curl -fsSL --max-time 10` (or `wget`) **GET** to `https://api.github.com/repos/Donchitos/Claude-Code-Game-Studios/releases/latest`. Nothing is sent beyond the request itself (your IP and the curl user agent). Only a `x.y.z` tag is kept from the answer. | **Yes**, one cache file: `~/.cache/claude-code-game-studios/latest-release` (or under `$XDG_CACHE_HOME`) |
| Session start | `detect-gaps.sh` | Checks whether an engine, a concept doc or code exists and prints suggestions ("run /start"). | No | No |
| Before every Bash/PowerShell call | `validate-commit.sh` | Exits at once unless the command contains `git commit`. Otherwise it reads staged files (`git diff`, `ls-files`, `cat-file`), checks data JSON validity and required GDD sections, and warns about hard-coded values and unowned TODOs. It **blocks** (exit 2) only a commit that stages invalid data JSON. | No | No (one temp file in `$TMPDIR`) |
| Before every Bash/PowerShell call | `validate-push.sh` | Acts only on `git push/tag/merge`, `gh`, `butler`, `steamcmd`. It prints a reminder for pushes to `main`/`master`/`release/*` and for tag, merge or deploy steps. Never blocks. | No | No |
| Before Write/Edit | `validate-registry.sh` | Only for `design/registry/entities.yaml` and `docs/architecture/tr-registry.yaml`: rebuilds the new content and warns if entries are removed or a status is invalid. | No | No (temp file) |
| Before Write/Edit | `validate-write.sh` | Warns about overwriting protected files, invalid `project.yaml` values, prototype/production import mixing, a string freeze, and subagents writing outside their scope. Never blocks. | No | No (temp file) |
| Before Read | `validate-read.sh` | **Refuses** (exit 2) a whole-file read of a design or architecture doc larger than 40 KB and tells Claude to read it by section. | No | No |
| After Write/Edit | `validate-assets.sh` | For files under `assets/`, `Assets/`, `Content/`: checks naming and JSON validity, and reports broken JSON back to Claude. | No | No |
| After Write/Edit | `validate-skill-change.sh` | If a `.claude/skills/` file changed, prints "run /skill-test". | No | No |
| Notification (permission/idle prompt) | `notify.sh` | Prints the message, then tries `powershell.exe` for a Windows balloon tip. On macOS that command does not exist and nothing happens. | No | No |
| Before compaction | `pre-compact.sh` | Appends a timestamp to `production/session-logs/compaction-log.txt`. | No | No |
| Stop (async) | `session-stop.sh` | Appends the session-state file, recent commits and the list of modified files to `production/session-logs/session-log.md`, plus a subagent-count summary. | No | No |
| Subagent start / stop | `log-agent.sh`, `log-agent-stop.sh` | Append one line ("Agent invoked/completed: <name>") to `production/session-logs/agent-audit.log`. | No | No |
| Subagent stop | `validate-agent-artifact.sh` | Reads the subagent transcript path Claude Code passes in and checks that the output file the subagent was told to write exists. | No | No |
| Status line (continuous) | `statusline.sh` | Prints context %, model name and project stage. | No | No |
| When a skill loads | `` !`...` `` lines in 68 skills | `yaml-helper.sh resolve_config --keys ...` (read-only config dump), `story-status.sh`, `git log --oneline -30`, `git tag --list`, `ls production/sprints/`. All read-only. | No | No |

Shared helpers used by the hooks:
- `yaml-helper.sh` is a YAML reader. It starts `python`/`python3` with inline programs that only parse `project.yaml`/`project.local.yaml`.
- `hook-input.sh`, `read-guard.sh`, `write-guard.sh`, `registry.sh` and `bug-stats.sh` read the tool-call JSON and project files and print TSV.

None of them touches the network or anything outside the project. `.claude/hooks/log-instructions.sh` exists but is not wired to any hook.

**Nothing runs on `git clone` itself.** There are no git hooks, no `.gitmodules`, no LFS, and no filter/diff drivers: `.gitattributes` only sets `eol=lf`. There is no root `package.json`, so no install scripts either.

## 4. Permissions the project grants (`.claude/settings.json`)

- `permissions.defaultMode: "default"` (ask-first). This is protective.
- **Allow rules, active for the whole session with no prompt:**
  - `Bash(dir *)`.
  - `Bash(python -m pytest *)` and `Bash(py -m pytest *)`. pytest executes any `conftest.py`/test code in the project.
  - 20 helper-script rules, `bash .claude/scripts/<name>.sh *`, for: artifact-check, adr-status, adr-dep-graph, agent-check, compat-inventory, cut-read, game-read, gdd-structure-check, `md-section` (list/extract/status), project-coherence, project-state, registry, `review-receipts` (check/hash), review-scope, story-facts, story-status, web-detect, write-guard.
  - Seven `yaml-helper.sh` read subcommands.
  - The sampled scripts only read and print. Exception: `project-coherence.sh` runs `<engine binary> --version` (see L3).
- **Deny rules** block `rm -rf` variants, force push, `git reset --hard`, `git clean -f` variants, `sudo`, `chmod 777`, reading or editing `.env*`, and editing `*.uasset`/`*.umap`. Equivalent PowerShell rules exist too. All of these are protective.
- **Absent (good):**
  - no `env` block, so no `ANTHROPIC_BASE_URL`, API keys, proxies, `NODE_OPTIONS`, `BASH_ENV` or `PATH` changes;
  - no `apiKeyHelper`, `awsAuthRefresh`, `awsCredentialExport`, `otelHeadersHelper` or `fileSuggestion`;
  - no `additionalDirectories`, `enableAllProjectMcpServers`, `enabledMcpjsonServers`, `extraKnownMarketplaces` or `enabledPlugins`;
  - no `.mcp.json`, `.claude/launch.json`, `.claude/settings.local.json`, `.vscode/`, `.devcontainer/` or `.idea/`.
- The only other settings keys are `statusLine` (the script above) and `worktree.baseRef: "head"`.

## 5. Findings by severity

### Critical
None.

### High
None.

### Medium

**M1. Skills pre-approve file writes and some code-running commands while they run.**
Claude Code's docs confirm the mechanism: `allowed-tools` lets Claude use the listed tools without asking, from the moment the skill is invoked until your next message. 70 of the 78 skills can also be started by Claude itself; only 8 set `disable-model-invocation`.

What is pre-approved:
- **Write** is pre-approved in 65 skills, **Edit** in 44 and **Agent** in 37. So while one of those skills runs, file edits inside its turn do not prompt, even though the project's mode is "default". The framework's "May I write?" rule is then only an instruction to the model. The project's own `.claude/docs/setup-requirements.md:131` says the same.
- The broadest grants:
  - `/prototype` (`.claude/skills/prototype/SKILL.md:6`):
    - `npm install --save-exact *`: any npm package, including its install scripts;
    - `npm run *`: any `package.json` script, a file Claude can also edit without a prompt in the same turn;
    - `npm ci` and `npm test`;
    - git operations: `git add -- *`, `git commit -m *`, `git rm src/*`, `git restore --source *`, `git tag ...`, `git init`;
    - `vendor-three.sh`, which runs `npm install three@0.186.1 esbuild@0.28.2` or downloads from `cdn.jsdelivr.net`;
    - `references-save.sh`, which reads the current session's transcript under `~/.claude/projects/` to extract pasted images into `references/`.
  - `/dev-story`: `Bash(godot *)`. `godot -s script.gd` runs arbitrary GDScript, so this is effectively code execution. Also `npm run smoke` and `npm run build:single`.
  - `/setup-engine`: **WebFetch** and **WebSearch** (unprompted web access), `npm ci*`, `pnpm/yarn/bun install --frozen-lockfile*`, `npm run build*`, `godot --headless --path . --import`.
  - `/smoke-check`: `timeout 900 godot --headless *`, `timeout 900 npm test`, `command -v *`.
  - `/story-done` and `/cut`: `git add`, `git commit -m *`.
  - `/design-review`: `grep -n -i -E *`. `/asset-audit`: `od *`, `stat *`, `file *`. Both are read-only but can read files anywhere on disk.

Why it matters:
- This is by design, documented in the CHANGELOG, and much narrower than earlier versions. It is not hidden or malicious.
- But it means "ask-first mode" is not a guarantee once a skill is running. If prompt-injected content enters the context during such a turn, Claude can write and run code in the project without a prompt. Examples of such content: a web page fetched during `/setup-engine`, a malicious npm package, or a game you import with `/prototype --from`.
- Fetches during `/setup-engine` are also unprompted, which in theory gives an exfiltration channel.

Nothing in the shipped skills tells Claude to do any of this.

### Low

**L1. Default-on network call at session start.**
`.claude/hooks/update-check.sh:128-166`, sourced from `session-start.sh:128-135`.
- What it does: once a day, a detached background job sends a GET request to `api.github.com` and writes `~/.cache/claude-code-game-studios/latest-release`.
- Why it is low: the response is reduced to a strictly validated `x.y.z` tag (lines 144-149), nothing is sent, and the only `eval` (line 61) interpolates loop variable names, not data.
- Why it is still a finding: it is opt-out, not opt-in. That contradicts the project's own `SECURITY.md` ("No silent network calls from hooks or skills unless explicitly documented and opt-in"). It is documented in `.claude/docs/effects-map.md` (section `updates.check`), but not in the README.
- How to turn it off: set `updates.check: false` in `project.yaml` or `project.local.yaml`, or set the `CI` environment variable.

**L2. Whole-session allow rule for pytest.**
`settings.json:14-15`. `python -m pytest *` runs project Python (conftest, plugins) without a prompt for the whole session. It is harmless in a fresh template, which has no Python files, but it is broader than the read-only helpers.

**L3. An allowlisted helper executes a binary named in project config.**
`.claude/scripts/project-coherence.sh:173-182`. For a Godot project it runs `"<engine.path from project.yaml>" --version`, and the script is on the session-wide allow list. Anyone who can edit `project.yaml` can therefore get an arbitrary executable launched without a prompt. Claude's edits to `project.yaml` themselves need approval outside pre-approving skills.

**L4. Hooks start Python from the project root without isolation.**
`yaml-helper.sh:103`, `validate-commit.sh:296`/`533`/`689`, `validate-assets.sh:134`. They use `python -`/`python -c` without `-I`, so a file named `re.py`, `json.py`, `shlex.py` or `subprocess.py` at the project root would be imported and executed on session start, Write/Edit or commit. The repo ships **no** `.py` files. This is a hardening note for later, if foreign files are dropped into the project root.

**L5. Session start injects local files into Claude's context.**
It previews `production/session-state/active.md` (gitignored, local) and the last 5 commit subjects. Both are channels for persistent prompt injection if those files or the commit history are tampered with. The shipped content is benign.

**L6. Documented sandbox escape hatch.**
`.claude/docs/run-and-observe.md:232` tells Claude to retry an engine launch with `dangerouslyDisableSandbox` on Linux/WSL2 when the sandbox blocks the game window. Claude Code still asks you first. `page-shot.sh:206` can pass `--allow-file-access-from-files` to a headless Chrome with a throw-away profile. That only affects your own generated game page.

### Informational

- No hidden Unicode in any file: no zero-width, bidi, BOM-mid-file or tag characters. The non-ASCII characters are ordinary dashes, arrows, box drawing and emoji.
- No base64 or hex blobs. No minified code outside the npm lockfiles.
- All HTML comments in Markdown are template guidance; none contains instructions.
- No instructions anywhere to:
  - fetch remote instructions at runtime, or install plugins, MCP servers or marketplaces;
  - edit `~/.claude` or other user-level config;
  - use `--dangerously-skip-permissions`/`bypassPermissions`, or hide actions from the user.
  The docs explicitly warn against `auto`/`bypassPermissions` (`.claude/docs/setup-requirements.md:134-137`). `CLAUDE.md` mandates asking before writes and forbids commits without instruction.
- External URLs in code:
  - `api.github.com` (update check);
  - `cdn.jsdelivr.net` (three.js, only from `vendor-three.sh` inside `/prototype`);
  - `git-scm.com` (a message string).
  `raw.githubusercontent.com` appears only as citations in `.claude/genres/sources.md`. `setup-requirements.md:15` shows the official `curl -fsSL https://claude.ai/install.sh | bash` Claude Code installer as documentation.
- Web templates (`.claude/engines/web/**`):
  - pinned versions, and all 386 lockfile entries resolve to `registry.npmjs.org`;
  - only `fsevents` has an install script (normal);
  - they are templates copied into a game on request, never installed at the repo root;
  - the JavaScript/TypeScript makes no network calls (only `localStorage` and the clipboard for a tuning panel).
- `one-shot-driver.js:73` contains `(0, eval)(fn)`. It emulates the string form of `setTimeout` inside the game page under test. Benign.
- `registry.sh:617-621` builds a shell loop from registry paths, correctly single-quote-escaped (`shq`). `game-read.sh:83` calls `system("cp ...")` only on its own temp paths.
- `/start` notes that a fresh clone's `origin` points at the template repo, and suggests (but does not run) `git remote rename origin template`.
- `notify.sh` uses `powershell.exe` on Windows only. It is a no-op on macOS.

## 6. Verdict

**SAFE WITH CAVEATS.** You can download and browse it safely: reading the files executes nothing, and nothing runs on `git clone`. It is also reasonable to open it in Claude Code, provided you understand the following:

1. **What runs automatically:** 15 local hook scripts and 1 status-line script. They print context, log to `production/session-logs/` and warn about mistakes, and do nothing else. The one exception is a daily background GET to GitHub's release API, which writes one cache file in `~/.cache` (L1).
2. **What a skill can do without asking:** `/prototype`, `/dev-story`, `/setup-engine`, `/smoke-check`, `/story-done` and `/cut` pre-approve, for their turn, file writes and some code-running commands: npm install/run, godot, git commit, and web fetch (M1).

## 7. Recommendations for a safe first run

**Prerequisites / what the user must prepare**
- Claude Code installed; `git`, `python3` and `bash` available (macOS has bash). `jq`, Node.js and Chrome are optional.
- Decide whether you accept the daily update check. If not, before the first session add this to `project.local.yaml` in the repo root (the file is gitignored):
  ```yaml
  updates:
    check: false
  ```
  Alternatively, start Claude Code with `CI=1` set.

**When opening it**
1. Start `claude` in the **repo root** (`/Users/mw/windsurf/Claude-Code-Game-Studios`). Read the workspace trust dialog: accepting it enables the hooks in section 3.
2. Stay in the default ("ask before edits") mode. Do not switch to `acceptEdits`/`auto` (Shift+Tab), and never use `--dangerously-skip-permissions` or `bypassPermissions`.
3. For a stricter first look, turn on Claude Code's sandbox (`/sandbox`, available on macOS). It confines Bash to the project folder and gates network access. Stronger still: run it under a separate macOS user account or in a VM, so `~/.ssh`, `~/.aws`, browser profiles and your other repos are out of reach.
4. Before running `/prototype`, `/dev-story`, `/setup-engine`, `/smoke-check`, `/story-done` or `/cut`, remember that they pre-approve writes and the commands listed in M1 for that turn. To browse without that, use read-only skills (`/help`, `/start`, `/next-step`, `/project-stage-detect`) or simply ask questions.

**What not to approve when prompted**
- `npm install`/`npx` of packages you did not ask for.
- `npx playwright install ...` (a ~100 MB download into your home folder), unless you want it.
- Any `dangerouslyDisableSandbox` retry.
- Edits to `.claude/settings*.json`, `CLAUDE.md`, `~/.claude/*` or shell rc files.
- `git push`. The clone's `origin` is the upstream template, so rename it first if you build your own project.

**For later**
- If you drop foreign files into the project root, make sure there are no stray `*.py` files there (L4).
- If you set an engine, check `engine.path` in `project.yaml` (L3).

## 8. Download and verification

- Cloned on 2026-12-06 with `git clone --no-recurse-submodules` (with `GIT_LFS_SKIP_SMUDGE=1`, although the repo uses no LFS) into `/Users/mw/windsurf/Claude-Code-Game-Studios`.
- `HEAD` is `abc0de79d6ceb0b5d7aa693945849b3937afbe6a`, the scanned commit. The working tree is clean. `.git/hooks/` contains only git's default `*.sample` files. There are no submodules.
- `diff -r -x .git` against the scanned quarantine copy reports **no differences** (794 files, no symlinks).
- Nothing was executed inside the clone.
