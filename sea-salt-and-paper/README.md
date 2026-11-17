# Sea Salt & Paper

A private online table for Sea Salt & Paper (2–4 players) with both expansions, Extra Salt and Extra Pepper, toggled in the lobby, following the
official Bombyx rulebook. Cloudflare Worker + one SQLite Durable Object per room +
static assets — no build step.

- `src/engine.js` — authoritative rules (pure functions, unit-tested)
- `src/worker.js` — rooms, seats and WebSockets (shared with Ra)
- `public/` — the table UI, the "Craft Table" folded-paper card art, synthesised sound
- `public/themes/` — selectable themes; see its README to add one with custom art
- `public/themes/origami/` — the default "Paper & Cloth" theme, style 4 of `prototypes/origami5/`:
  linen cards with deckle-cut paper models for every card (base, Extra Salt, Extra Pepper
  events) on the Craft Table, a fanned hand that sways like cloth, and the pennant banner
- `public/themes/paper-cloth/` — "Paper & Cloth Corkboard": detailed models on a corkboard
- `prototypes/` — the design explorations; origami style 4 (paper & cloth) is the default

```bash
npm test                 # rules tests
npx wrangler dev         # local table
npx wrangler deploy      # https://sea-salt-and-paper.beancryptomogul.workers.dev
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
- **Extra Salt** adds 8 cards (66 in all): 2 jellyfish, lobster, cast of crabs, seahorse,
  3 starfish. Colours (my assignment, matching the chart's expansion totals): jellyfish
  purple / light blue, lobster black, cast of crabs yellow, seahorse white, starfish dark
  blue / green / pink. Trios = a duo + a starfish (3 points, no effect).
- **Extra Pepper** reveals one of 12 events each round. After scoring it goes to the
  unique most (▲) or fewest (▼) points; a tie discards it. The ▲/▼ for each card is
  provisional (hindering rules ▲, helpful ones ▼) — set `award` in `EVENTS` to match the
  card pictograms.
- Shark + swimmer: the thief and the victim are told which card moved; others are not.
- Card names use Josefin Sans capitals in Craft Table and a Caveat hand on a stitched label
  in Paper & Cloth.
- An Extra Pepper card a player holds lies face up in front of them (their panel, your Played
  column, their row of the round results) and flies there when won; `test/events.test.js`
  checks every card's award direction and that its rule applies to its holder.
- Card art is original; no artwork or photographs from the published game are used.
