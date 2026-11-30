# Party lobbies

The hub (`hub/`, Worker `boardgames`) owns accounts, lobbies and stats. Each game keeps its own Worker, rules, theme and deploy. A game joins the lobby system through one small contract, so a broken game deploy breaks only that game.

## How a game is played from a lobby

1. The host picks a game card and presses Start. The `Party` Durable Object records a match in D1 and signs one ticket per player with `PARTY_SECRET`. A ticket holds the match id, a 4-letter room code, the roster and the player's seat.
2. The lobby page loads the game in an iframe at `<game origin>/?ticket=…`. `party-embed.js` posts the ticket to `/api/party/seat`. The game Worker checks the signature, builds the room from the roster the first time (the party host is the table host), and returns a normal seat token. The game client then resumes that seat as it always has.
3. When `result(state)` turns non-null, the game Worker sends a signed report to the hub through its `PLATFORM` service binding. It retries until delivered. A "play again" inside the game sends another report with the next `seq`.
4. The hub turns the report into stats rows (see `hub/src/stats.js`) unless the match is closed. A match closes when the party returns to the lobby or the host leaves, so abandoned games never count.

## The result shape

`result(state)` is a pure function in the game's `src/engine.js`. It returns `null` while the game is running.

```js
{ kind: "versus", mode: null, sides: [{ players: [seatId], place: 1 }, ...] }   // place 1 wins; ties share a place
{ kind: "coop", mode: null, players: [seatId], success: true, reached: 9, goal: 8, of: 12 }
```

`mode` separates leaderboards (for example Wavelength or Shadows in the Forest variants); `null` means "standard". Any seat that is not on the party roster is treated as a bot. A versus game counts for a player only if at least one person sits on another side. A co-op game counts when at least two people played.

## Enrolling a game

For games on the shared vanilla room plumbing (most of the shelf):

1. Add `export function result(s)` to `src/engine.js`, with a test.
2. Run `node shared/party/enroll.mjs <folder>`. It patches `src/worker.js` and `wrangler.jsonc` and copies this folder's `embed.js` into `public/party-embed.js`. Rerunning it is safe.
3. In `public/index.html`, replace the game's main script tag:
   ```html
   <script src="/party-embed.js" data-app="/app.js" data-seat="local:azul-seat-{code}" data-room-param data-status="#roundTag, #bagTag"></script>
   ```
   `data-seat` says where the client keeps its seat (`local:<key>` stores the token, `session:<key>` stores the seat JSON). Add `data-room-param` if the client reads `?room=`, and `data-module` if the app is an ES module. `data-status` lists elements whose text becomes banner chips.
4. Add `"party": true` to the game in `hub/public/games.json` (and `"bots": true` if it can fill seats with bots). `hub/test/enrolled.test.js` checks every enrolled game.

Games with their own worker (Catan, Decrypto, the React games and others) need the same four pieces wired by hand.

## Local development

`cd hub && npm install && npm run dev` starts the hub on :8787 and every enrolled game on its own port, connected through wrangler's dev registry. It writes a shared `PARTY_SECRET` into each `.dev.vars`.

## Before the first deploy

- Create the D1 database (`wrangler d1 create boardgames`) and put its id in `hub/wrangler.jsonc`.
- Set the same secret on the hub and every enrolled game: `wrangler secret put PARTY_SECRET`.
- Deploy the hub first, since game deploys need the `boardgames` service to exist.
