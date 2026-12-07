---
name: nowa-gra
description: Start a brand-new game with the child — a short friendly chat about the idea, a game card, and a first playable version. Use when the game card (docs/GAME_CARD.md) is still empty, when the child describes a new game idea, or says things like "nowa gra", "zróbmy grę", "chcę zrobić grę", "new game".
argument-hint: "[pomysł na grę]"
---

# Start a new game

Goal: from a child's idea to something they can **play within a few minutes**,
asking as little as possible. Everything technical is decided silently (see
CLAUDE.md).

## 1. Understand the idea (at most 3 short questions)

If the child already described an idea (in $ARGUMENTS or in the chat), start
from it. If they have no idea yet, offer three fun one-line pitches (numbered)
of different kinds, e.g. a catching game, a maze, a jumping game, and let them
pick or say their own.

Then ask only what changes how the game plays and is not already clear, one
question per message, each with 2–3 numbered suggestions and "or your own idea":

1. **Who or what do you play?** (a cat, a spaceship, a ball…)
2. **What do you do / how do you win?** (collect stars, dodge meteors, reach the flag…)
3. **What makes it tricky or fun?** (enemies, a timer, getting faster…)

Skip any question the child already answered. If they say "you choose" or seem
impatient, pick for them and move on. Never ask about technology, screens,
devices or file names.

## 2. Write the game card

Replace the whole of `docs/GAME_CARD.md` (removing the `EC:EMPTY` line) with a
short card written **in the child's language**, using their own words where
possible. Headings (translate them):

- Title (invent a fun one if they have none, and offer to change it)
- The idea — 1–2 sentences, in the child's words
- How to play — controls
- Goal and rules — how you win, how you lose, scoring
- Characters and world
- Look and sound
- Ideas for later — anything they mentioned that is not in the first version

Do not show the card to the child; just mention you wrote down their idea.

## 3. Build the first playable version

- Smallest version that is already fun: the player character, the main action,
  one simple challenge, a score or goal, a start and a "play again".
- Follow the CLAUDE.md tech ladder (rung 1 unless the idea truly needs more).
- Make it look good from the first minute: colourful background, smooth
  movement, a clear title, big readable text, a short "how to play" hint on
  screen.
- Check it works (CLAUDE.md "Check before you announce"), then make a save
  point, e.g. `git add -A && git commit -m "Pierwsza wersja gry"`.

## 4. Hand it over

Show the game (see the `pokaz` skill), then in 2–4 short lines: what it is, how
to play (keys), and 2–3 numbered ideas for what to add next from their
"Ideas for later" or your own suggestions.
