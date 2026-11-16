# Ra

A private online table for Reiner Knizia's Ra (2–5 players), following the
Pharaoh Edition rulebook, with the **Traders** expansion as a lobby toggle.
Runs on Cloudflare Workers with one SQLite Durable Object per room and static
assets — no build step.

- `src/engine.js` — authoritative rules (pure functions, fully unit-tested)
- `src/worker.js` — rooms, seats and WebSockets
- `public/` — the table UI ("Night on the Nile"), original tile icons, synthesised sound
- `public/themes/diorama/` — the default theme: every tile is an animated low-poly
  isometric scene (see `public/themes/README.md`); the flat icons remain as "Painted Papyrus"
- `public/hints.js` — the score badge on every board space (a sun for end-of-epoch points, a
  pyramid for end-of-game points); `test/hints.test.js` checks it against the engine's scoring
- `scripts/hub-cover.mjs` — rebuilds Ra's Game Night hub cover from the diorama tiles
- `prototypes/` — the three design explorations; design B was chosen. `diorama.html`
  compares the three diorama framings (A, the square slab, was chosen) and
  `diorama-gallery.html` shows every tile

```bash
npm test                 # rules tests
npx wrangler dev         # local table
npx wrangler deploy      # https://ra.beaneucalyptus2.workers.dev
```

## Rules notes

- Ra track length: 6 / 8 / 9 / 10 Ra tiles for 2 / 3 / 4 / 5 players; the auction track holds 8 tiles.
- A Ra tile drawn onto the last space ends the epoch with no auction.
- Ra drawn and everyone passes: tiles stay. Ra invoked on a full track and everyone
  passes: tiles are discarded. Ra invoked on a non-full track: the Ra player must bid if all others pass.
- War and Earthquake let the owner choose which two tiles to lose; Funeral and
  Drought (Floods first, then Niles) resolve automatically.
- Scores are shown openly (the tabletop game keeps scoring tokens face down).
- Tile art is original iconography in the rulebook's colour families; no artwork from the published game is used.
