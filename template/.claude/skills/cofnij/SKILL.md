---
name: cofnij
description: Go back to an earlier version of the game (undo). Use when the child says "cofnij", "wróć", "przywróć", "było lepiej", "zepsułeś", "undo", "go back", or wants an earlier version back. Also use to bring back a version they undid by mistake.
argument-hint: "[ile kroków albo co cofnąć]"
---

# Undo: go back to an earlier save point

Every save point is a git commit. Going back never deletes history: it creates
a new save point that looks like the old one, so it can always be undone again.

1. List the recent save points:
   `git log -8 --date=format:'%H:%M %d.%m' --format='%h|%ad|%s'`
2. Decide which one they want:
   - "cofnij" / "undo" with nothing else → the save point **before** the most
     recent change (skip autosaves that only contain tiny leftovers if that is
     obviously what they mean).
   - They describe it ("before the dragon", "when it was blue") → pick the
     matching message.
   - Unclear → show 3–5 save points as a numbered list in the child's language
     (time + the message, no hashes or technical words) and ask which one.
3. Restore that version of the whole project and save it as a new save point:
   ```
   git restore --source=<hash> --staged --worktree -- .
   git commit -m "Powrót do: <message of that save point>"
   ```
   (Translate "Powrót do" to the child's language if it is not Polish.)
4. Make sure the game still runs (the dev server live-reloads; check
   `.studio/browser-errors.log`), then tell the child in one line which version
   is back and that you can bring the newer one back too if they change their mind.
