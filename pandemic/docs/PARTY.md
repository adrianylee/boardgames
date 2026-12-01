# Pandemic in hub lobbies

Pandemic is a "Set up" game on the board-games hub: its settings are declared in `party.json`, so `hub/scripts/game-options.mjs` marks it `"setup": true`. The lobby's Set up button seats everyone at one table, where everyone sees difficulty, role selection and touch move and only the host changes them and presses Start. Anyone who joins the lobby while the table is still on that screen gets a seat (`seatLate`), until four are seated; the table tells the hub when it is open, full or has begun (`trackResult(..., { join })`). The standalone site keeps working as before: create and join are unchanged, and a table that did not come from a lobby never reports anything.

## The wiring

| Piece | Where |
| --- | --- |
| Result | `result(room)` in `src/room/room.ts`. Null until the game is won or lost, then `{ kind: "coop", mode: null, players: [seat ids], success, reached: cures discovered, unit: "cures", goal: 4, of: 4 }`. Difficulty stays out of `mode`, so every game lands on one board. Tests: `test/room/result.test.ts`. |
| Seat route | `POST /api/party/seat` in `src/worker.ts` checks the ticket with `verify` from `shared/party/server.js` and the Worker's `PARTY_SECRET`. The first ticket builds the table from the roster with `seatRoom` (seat ids are the hub's roster ids, the party host is the table host). Each ticket returns a normal `{ code, id, token }` seat. A ticket for another match on the same code gets 409, a player not on the roster gets 403, and `/api/<code>/join` on a lobby table gets 403. |
| Reports | `persist()` runs `trackResult` after every change and `flushResults` sends the signed report to the hub through the `PLATFORM` service binding. An undelivered report is retried on the next change at the table and by the Room alarm every 60 seconds. Going back to the setup screen and starting again reports the next game with the next `seq`. |
| Binding | `wrangler.jsonc`: `"services": [{ "binding": "PLATFORM", "service": "boardgames" }]`. Without the binding or the secret, tickets are refused and reports stay queued; standalone tables are untouched. |
| Build | `wrangler.jsonc` `build.command` runs `npm run build`, so `wrangler deploy` (and the repo's deploy workflow, which does not commit `public/app.js`) bundles the client first. |
| Embed | `public/party-embed.js` is a copy of `shared/party/embed.js` (`hub/test/enrolled.test.js` checks they match). `public/index.html` loads the app through it with the seat key `pandemic-seat-{code}`, `data-room-param`, `data-bar="header.banner"`, status chips from `#outbreakTag` and `#epidemicTag` (hidden text kept current by the table), and hides the lobby's invite link, room code and Remove buttons. |
| Iframe shell | `src/client/shell/main.ts` hides the theme button when framed, so the hub banner copies only sound, music and rules (invite and leave are skipped by the embed). It also tries to unlock audio at boot, which succeeds because the hub's iframe allows autoplay after the player's click on the hub page. |

## Tests

- `npm test` runs every unit test, including the result tests.
- `npm run test:party` starts this Worker and a fake hub Worker (`test/worker/fake-platform`, named `boardgames`) under `wrangler dev`, seats two players from signed tickets, plays two games over the normal socket and checks the signed reports, the retry and `seq`.
- From `hub/`, `npm test` runs `enrolled.test.js`, which checks the embed, the binding, the seat route and the banner colour.

## Going live

The production hub already holds the master secret in `hub/.env.production` (not in the repository). Pandemic's key is derived from it.

1. Deploy the game with the new binding: from `pandemic/`, `npm ci` then `npx wrangler deploy`, or push to `main` and let the deploy workflow ship the `pandemic` folder. The `boardgames` Worker already exists, so the binding resolves.
2. Set the game's key, from `hub/` with `hub/.env.production` present: `node scripts/set-game-keys.mjs pandemic`. This also re-puts the hub's own `PARTY_SECRET` (same value).
3. Deploy the hub so `games.json` and `art/covers/pandemic.webp` go live: from `hub/`, `npm run deploy` (it runs the hub tests and migrations first), or let the workflow deploy `hub`.
4. Check: open a lobby, pick Pandemic, press Set up with two players, finish a game, and look for it on the Pandemic leaderboard.

Until step 2 is done the lobby's Set up shows "Invalid ticket." in the frame, so do step 3 last.
