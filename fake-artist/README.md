# A Fake Artist Goes to New York

Online A Fake Artist Goes to New York for 5 to 10 players, in a "Gallery Opening" look: a white-cube gallery wall,
a black-framed canvas on a white mat, museum wall labels, and red "sold" dots for votes. One Cloudflare Worker with a
Durable Object per room, plain JS, no build step. Live at https://fake-artist.beancryptomogul.workers.dev.

```
npm install
npm run dev      # wrangler dev on :8941 (run from a Windows path, not the WSL UNC path)
npm test         # rules: turn order, auto-skip, scoring, vote ties, the fake's guess, late joiners
```

- `src/engine.js` holds the rules as pure functions. Randomness and the set of away players come in as arguments.
- `src/worker.js` is the room plumbing from no-thanks plus presence: a seat with no open socket for 6 seconds is
  away, and `settle()` skips its drawing turn, its vote, its Question Master duties and the fake's guess. An alarm
  fires when a grace period runs out so the skip happens with nobody touching the table.
- `public/categories.js` is the list of 100 categories the Question Master picks from.
- `public/app.js` draws on two stacked canvases: committed lines below, the stroke in progress above. A stroke is one
  pointer press to release (mouse, pen or touch), smoothed with midpoint quadratics, simplified with
  Ramer-Douglas-Peucker and sent as one flat point list after the player confirms it. Other players see a pen
  wiggle while someone draws, then the new line animates in.

## Rules as implemented

- The QM chooses a category from the list (seen by all) and types the title. The fake is picked at random among
  the artists who are present. The QM picks who draws first; turns go round the seats twice.
- Every artist, the fake included, votes for another artist. Votes stay hidden until the last present artist has
  voted. The fake is caught only if they alone have the most votes; a tie or the wrong artist lets them escape.
- A caught fake guesses once. A match ignoring case, accents, leading articles and a plural counts at once;
  anything else goes to the QM to accept or reject.
- Fake escapes or guesses: fake and QM score 2. Fake caught and wrong: every other artist dealt in scores 1. First to
  the target (5 by default; 3, 7 or 10 in the lobby) wins, and a shared top score is a shared win.
- The QM passes to the next seat on the left each round, skipping anyone away.
- A player who joins mid-round sits out without seeing the title and is dealt in when the next round starts.
- Colours come from ten hand-picked pens (Okabe-Ito and Tol based), shuffled per room.
