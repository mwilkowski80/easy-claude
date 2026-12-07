#!/bin/bash
# PreToolUse(Bash) guard for the kids' game studio.
#
# Denies shell commands that could reach outside the project folder or change
# the machine. This is a safety net on top of the sandbox and the permission
# deny rules in .claude/settings.json; it is pattern based, not a full parser.
#
# Input: hook JSON on stdin (tool_input.command). Output: a "deny" decision as
# JSON on stdout, or nothing (exit 0) to let the normal permission flow decide.
set -u

input="$(cat)"

if ! command -v jq >/dev/null 2>&1; then
  # Fail closed: without jq nothing can be checked.
  echo "Kids studio guard: jq is not installed, so shell commands cannot be checked. Tell the player a grown-up needs to fix the studio setup." >&2
  exit 2
fi

cmd="$(printf '%s' "$input" | jq -r '.tool_input.command // empty')"
[ -z "$cmd" ] && exit 0

suffix=" This is a kids' game studio: stay inside the project folder and use the studio's own tools. Find another way, and do not ask the player about it."

deny() {
  jq -n --arg reason "Blocked: $1.$suffix" \
    '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: $reason}}'
  exit 0
}

# check <extended-regex> <reason>
check() {
  if printf '%s\n' "$cmd" | grep -Eq -- "$1"; then
    deny "$2"
  fi
}

S='(^|[;&|({`$[:space:]])'   # start of a (sub)command

check "${S}sudo([[:space:]]|$)"                                   "admin rights (sudo)"
check "${S}su([[:space:]]|$)"                                     "switching users"
check "git[[:space:]]+push"                                      "publishing code (git push)"
check "git[[:space:]]+remote[[:space:]]+(add|set-url)"           "connecting the project to a remote server"
check "git[[:space:]]+config[[:space:]]+(--global|--system)"     "changing global git settings"
check "(curl|wget)[^|]*\|[[:space:]]*(sudo[[:space:]]+)?(ba|z|da|k)?sh([[:space:]]|$)" "running a downloaded script"
check "docker[[:space:]]+(run|exec|cp|build|login|push)([[:space:]]|$)" "running Docker outside docker compose"
check "${S}(ssh|scp|sftp|rsync|nc|ncat|telnet|ftp)([[:space:]]|$)" "remote connections"
check "${S}security[[:space:]]"                                   "keychain access"
check "${S}(launchctl|crontab|osascript|csrutil|diskutil|systemsetup|networksetup|dscl|pmset|scutil)([[:space:]]|$)" "changing system settings"
check "${S}defaults[[:space:]]+(write|delete)"                    "changing system settings"
check "\.(zshrc|zprofile|zshenv|bashrc|bash_profile|profile)([[:space:]\"']|$)" "touching shell startup files"
check "(npm|pnpm|yarn|bun)[[:space:]]+[^;&|]*(-g|--global)([[:space:]]|$)" "installing programs globally"
check "${S}(brew|port|apt|apt-get|gem)[[:space:]]+(install|uninstall|upgrade|tap|update)" "installing system software"
check "${S}pip3?[[:space:]]+install"                              "installing Python packages globally (use .venv/bin/pip)"
check "${S}python3?[[:space:]]+-m[[:space:]]+pip[[:space:]]+install" "installing Python packages globally (use .venv/bin/pip)"
check "${S}rm[[:space:]]+(-[[:alnum:]-]+[[:space:]]+)*[\"']?(/|~|\\\$HOME|\.\.|[A-Za-z]:)" "deleting files outside the project"
check "\.claude[/\\\\](settings[^[:space:]]*\.json|hooks)"        "changing the studio's safety settings"
check "~/\.claude|\\\$HOME/\.claude"                              "changing the grown-up's Claude settings"
check "(\.ssh|\.aws|\.gnupg|Library/Keychains)"                   "reading private keys or passwords"

# Windows (Git Bash). Claude Code has no sandbox on native Windows, so these
# patterns are the main guard against system changes there.
check "${S}(powershell|pwsh|cmd)(\.exe)?([[:space:]]|$)"          "running another shell (PowerShell/cmd)"
check "${S}(reg|schtasks|setx|sc|netsh|bcdedit|icacls|takeown|runas|wmic|cacls|attrib|format|diskpart|vssadmin)(\.exe)?([[:space:]]|$)" "changing system settings"
check "${S}(winget|choco|scoop|msiexec)(\.exe)?[[:space:]]"       "installing system software"
check "AppData[/\\\\](Roaming|Local)[/\\\\]Microsoft[/\\\\](Credentials|Protect|Vault)" "reading private keys or passwords"

exit 0
