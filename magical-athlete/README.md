# Magical Athlete

An online table for Magical Athlete with the base game and Second Wind merged into one game: 72 racers, four boards, 2 to 6 players. It runs as one Cloudflare Worker with a SQLite Durable Object per room.

## Layout

- `src/racers.js` is the racer registry. Each of the 72 racers is one entry with its name, set, power text and phase hooks.
- `src/race.js` runs one race as a state machine over an explicit event queue. The header comment explains the resolution order.
- `src/boards.js` holds the four boards, the random special-square placement and the twist cards.
- `src/engine.js` is the game flow: lobby, draft, racer picks, four races, scoring, rematch.
- `src/worker.js` handles rooms, seats, WebSockets, chat and nudges.
- `public/` is the client. `board.js` draws the boards, `art.js` and `art-1.js` to `art-3.js` draw the racers, and `app.js` plays each race's event trail on the board.
- `RULES.md` lists every rules decision with its rulebook page.

## Commands

```
npm test          # engine, per-racer, rules and flow tests, plus the quick interaction sweep
npm run sweep     # full interaction sweep: every racer pair and chaining triple on all four boards
npm run dev       # wrangler dev (run it from a local disk, not the WSL UNC path)
npm run deploy
```

## Tools

- `node tools/sheet.mjs <out.png> [ids=a,b] [cols=8] [names=0]` renders the racer contact sheet with headless Chrome.
- `node tools/play.mjs <base url> <out dir> [players] [phone seat] [races]` plays a game through the real UI in separate browser contexts and saves screenshots.

## Adding a racer

Add one entry to `RACERS` in `src/racers.js` using the hooks listed at the top of that file, draw it in one of the `public/art-*.js` files, give it a line in `LOOK` in `public/app.js`, and add a behaviour test to `test/racers.test.js`. The coverage test fails until the new racer has one.
