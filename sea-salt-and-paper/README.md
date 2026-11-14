# Sea Salt & Paper

A private online table for Sea Salt & Paper (2–4 players, base game), following the
official Bombyx rulebook. Cloudflare Worker + one SQLite Durable Object per room +
static assets — no build step.

- `src/engine.js` — authoritative rules (pure functions, unit-tested)
- `src/worker.js` — rooms, seats and WebSockets (shared with Ra)
- `public/` — the "Craft Table" UI, original folded-paper card art, synthesised sound
- `public/themes/` — selectable themes; see its README to add one with custom art
- `prototypes/` — the three design explorations; design C was chosen

```bash
npm test                 # rules tests
npx wrangler dev         # local table
npx wrangler deploy      # https://sea-salt-and-paper.adrianylee.workers.dev
```

## Rules notes

- 58 cards; counts per type, duo effects, scoring tables, STOP / LAST CHANCE and the
  40 / 35 / 30 targets are taken from the rulebook.
- Colour totals match the published ColorADD chart (dark blue 9, light blue 9, black 8,
  yellow 8, green 6, white 4, purple 4, grey 4, light orange 3, pink 2, orange 1). Which
  card type carries each colour is in `DECK` in `src/engine.js`; the single orange card
  is a sailor.
- A LAST CHANCE caller wins the bet on a tie. Their cards cannot be stolen.
- If only one card is left in the deck, drawing takes it with no discard.
- If the deck is empty at the end of a turn, the round ends with no scoring.
- After a void round, the next round starts with the player left of the previous starter
  (the rulebook is silent on this case).
- Card art is original; no artwork or photographs from the published game are used.
