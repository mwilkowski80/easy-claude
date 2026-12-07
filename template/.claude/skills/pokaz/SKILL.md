---
name: pokaz
description: Show or restart the game so the child can play it. Use when the child wants to play or see the game ("pokaż", "pokaż grę", "chcę zagrać", "gdzie jest gra?", "nic nie widzę", "play"), after building something new, or when the preview seems stuck.
---

# Show the game

The game is served by the studio dev server at http://localhost:__EC_GAME_PORT__.

1. **Is it already running?**
   `curl -s --max-time 2 http://localhost:__EC_GAME_PORT__/__studio/health`
   - Returns `{"ok":true,...}` → it is running. Files are live-reloaded, so a
     running game already shows the newest version.
   - No answer → start it (step 2).
2. **Start it.**
   - In the Claude desktop app: start the **"Game"** dev server
     (`.claude/launch.json`) and open it in the Browser pane.
   - In the terminal (CLI): run exactly `node tools/serve.mjs` using the Bash
     tool's run_in_background option (no `nohup`, no `&`, no redirects), wait a
     moment, and check the health URL again. Then try to open it for the
     child with `open http://localhost:__EC_GAME_PORT__` (on Windows:
     `start http://localhost:__EC_GAME_PORT__`); the sandbox usually
     does not allow that, so if it fails, simply give them the link to click
     (do not explain why).
   - If it fails because the port is busy, follow "If something technical
     blocks you" in CLAUDE.md.
3. **Check it** (if you have a browser/preview tool): the page shows the game,
   no errors in the console, and `.studio/browser-errors.log` has nothing new.
   Fix anything wrong before handing over.
4. **Tell the child** in one or two short lines that the game is ready and how
   to play (which keys). If they are using the desktop app, it appears next to
   the chat; otherwise in the browser window that just opened. Never mention
   servers, ports or commands.
