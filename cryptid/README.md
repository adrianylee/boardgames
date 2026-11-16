# Cryptid

A private online table, deployed as the `cryptid` Cloudflare Worker (one SQLite Durable Object per room, static assets, no build step).

- `src/engine.js` — authoritative rules (pure functions, unit-tested)
- `src/worker.js` — rooms, seats, WebSockets, chat and nudges (shared with Ra)
- `public/` — the table UI, original artwork and synthesised sound
- `prototypes/` — the three design directions; A (Field Journal) was chosen

```bash
npm test
npx wrangler deploy      # https://cryptid.beaneucalyptus2.workers.dev
```

## Rules notes

- The map is an original, randomly generated 12 × 9 hex board (published map tiles are not reproduced): five terrains, three bear and three cougar territories, and a standing stone and shack in white, green and blue (plus black in advanced mode).
- Clues use the rulebook's six families; advanced mode adds negated clues. Each game's clues meet in exactly one space and every clue is needed.
- The server answers questions and searches honestly from each player's clue. Players choose only where their own cubes go (setup cubes and cubes owed after a "no").
- If you search a space that already has your disc and no other space your clue allows is free, the search continues without the extra disc (the rulebook does not cover this).
- Hints from the rulebook's hint table are not implemented.