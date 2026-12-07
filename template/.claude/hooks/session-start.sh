#!/bin/bash
# SessionStart hook: give Claude a short status of this game project.
# Whatever this prints is added to Claude's context (not shown to the player).
set -u

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

echo "Kids game studio: session status (internal; do not read this out to the player)."
echo "- Game: \"__EC_PROJECT_NAME__\", URL http://localhost:__EC_GAME_PORT__ (dev server \"Game\" in .claude/launch.json, or: node tools/serve.mjs)."

if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  count="$(git rev-list --count HEAD 2>/dev/null || echo 0)"
  echo "- Save points so far: ${count}. Latest:"
  git log -5 --date=format:'%Y-%m-%d %H:%M' --format='    %h  %ad  %s' 2>/dev/null
else
  echo "- WARNING: this folder is not a git repository, so save points do not work. Run: git init && git add -A && git commit -m \"Start\"."
fi

if grep -q 'EC:EMPTY' docs/GAME_CARD.md 2>/dev/null; then
  echo "- The game card (docs/GAME_CARD.md) is still empty: this is a brand-new game. Greet the player and start with the nowa-gra skill."
else
  echo "- The game card (docs/GAME_CARD.md) describes the game so far. Greet the player, remind them in one sentence what the game is, and ask what to do next."
fi

log=".studio/browser-errors.log"
if [ -s "$log" ]; then
  echo "- The browser reported $(grep -c '^20' "$log") error line(s) in $log. Check the latest ones and fix them quietly before or while doing the next change."
fi
exit 0
