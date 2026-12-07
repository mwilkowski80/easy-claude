#!/bin/bash
# Stop hook: after every Claude turn, commit anything left uncommitted as an
# automatic save point, so the player can always go back (/cofnij).
# Never blocks and never prints to stdout; failures are logged to
# .studio/hooks.log so they do not disappear silently.
set -u

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || exit 0
[ -z "$(git status --porcelain 2>/dev/null)" ] && exit 0

if ! out="$(git add -A 2>&1 && git commit -q -m "__EC_AUTOSAVE_LABEL__ $(date '+%Y-%m-%d %H:%M')" 2>&1)"; then
  mkdir -p .studio
  printf '%s:ERROR:autosave:%s\n' "$(date '+%Y-%m-%dT%H:%M:%S')" "$out" >> .studio/hooks.log
fi
exit 0
