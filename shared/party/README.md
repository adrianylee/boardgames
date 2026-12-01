# Party lobbies

The hub (`hub/`, Worker `boardgames`) owns accounts, lobbies and stats. Each game keeps its own Worker, rules, theme and deploy. A game joins the lobby system through one small contract, so a broken game deploy breaks only that game.

## How a game is played from a lobby

1. The host picks a game card and presses Start. The `Party` Durable Object records a match in D1 and signs one ticket per player with that game's key. A ticket holds the match id, a 4-letter room code, the roster, the player's seat and `a` (autostart).
2. The lobby page loads the game in an iframe at `<game origin>/?ticket=…`. `party-embed.js` posts the ticket to `/api/party/seat`. The game Worker checks the signature, builds the room from the roster the first time (the party host is the table host), and returns a normal seat token. The game client then resumes that seat as it always has. Once everyone on the roster has the table open, `autoStart` presses the game's own Start, so the lobby's Start is the only one. A game that needs setup first (adding bots, choosing options) gets `"setup": true` in `games.json`, and its own Start stays in charge.
3. When `result(state)` turns non-null, the game Worker sends a signed report to the hub through its `PLATFORM` service binding. It retries until delivered. A "play again" inside the game sends another report with the next `seq`.
4. The hub turns the report into stats rows (see `hub/src/stats.js`) unless the match is closed. A match closes when the party returns to the lobby or the host leaves, so abandoned games never count.

## The result shape

`result(state)` is a pure function in the game's `src/engine.js`. It returns `null` while the game is running.

```js
{ kind: "versus", mode: null, sides: [{ players: [seatId], place: 1 }, ...] }   // place 1 wins; ties share a place
{ kind: "coop", mode: null, players: [seatId], success: true, reached: 9, goal: 8, of: 12 }
```

A versus report may add `scores: { [seatId]: number }`, each player's final money or points; the game's `score` setting in `games.json` says how boards show it (`max` for best money, `min` for lowest score, `sum` for a running total such as Cactus lifetime points, which players can reset). A one-player timed run reports `{ kind: "solo", mode, players: [seatId], seconds }` and gets its own tab of fastest times (Spot It's Time Trial).

`mode` separates leaderboards (for example Wavelength or Shadows in the Forest variants); `null` means "standard". Any seat that is not on the party roster is treated as a bot. A versus game counts for a player only if at least one person sits on another side. A co-op game counts when at least two people played.

## Extra stats (optional)

A game can show its own numbers under its rankings, the way Dice Mogul 2 shows coins stolen, coins earned, buildings built and fastest win.

1. Declare them on the game's card in `hub/public/games.json`:
   ```json
   "stats": [{ "key": "stolen", "label": "Coins stolen", "agg": "sum" }, { "key": "fastestWin", "label": "Fastest win", "agg": "min", "format": "duration" }]
   ```
   `agg` is how games add up for a player: `sum`, `max`, `min` or `avg`. `format: "duration"` shows whole seconds as minutes and seconds.
2. Add `stats: { [seatId]: { stolen: 7, fastestWin: 754 } }` to the object `result()` returns. Leave a key out for a player it doesn't apply to (Dice Mogul 2 gives a game time only to the winner).

The numbers travel in the same report as the result, so they cost no extra requests. The hub keeps only declared keys, only for accounts whose game counted, and ignores retries.

## Enrolling a game

For games on the shared vanilla room plumbing (most of the shelf):

1. Add `export function result(s)` to `src/engine.js`, with a test.
2. Run `node shared/party/enroll.mjs <folder>`. It patches `src/worker.js` and `wrangler.jsonc` and copies this folder's `embed.js` into `public/party-embed.js`. Rerunning it is safe.
3. In `public/index.html`, replace the game's main script tag:
   ```html
   <script src="/party-embed.js" data-app="/app.js" data-seat="local:azul-seat-{code}" data-room-param data-status="#roundTag, #bagTag"></script>
   ```
   `data-seat` says where the client keeps its seat: `local:<key>` or `session-token:<key>` store the token, `local-json:<key>` or `session:<key>` store the seat JSON. If the game's top bar shows game information (Voidwake's renown track), set `data-bar="none"` to keep it visible and list only its invite and leave controls in `data-hide`. Vite-built games register `shared/party/vite-plugin.mjs` so the embed tag survives the build. Add `data-room-param` if the client reads `?room=`, and `data-module` if the app is an ES module. `data-status` lists elements whose text becomes banner chips. `data-hide` lists the game's own invite links and room codes outside its top bar, since the lobby owns inviting.
4. Add `"party": true` to the game in `hub/public/games.json` (and `"bots": true` if it can fill seats with bots). `hub/test/enrolled.test.js` checks every enrolled game.

Games with their own worker (Catan, Decrypto, the React games and others) need the same four pieces wired by hand.

## Local development

`cd hub && npm install && npm run dev` starts the hub on :8787 and every enrolled game on its own port, connected through wrangler's dev registry. It writes the hub's `PARTY_SECRET` and each game's own derived key into their `.dev.vars`. `node scripts/e2e-local.mjs` then checks the lobby end to end (one Start, a rename reaching the lobby and leaderboard, switching games).

## Keys

The hub holds the master `PARTY_SECRET`. Each game holds only `gameKey(master, gameId)` from `shared/party/server.js`, so a leak from one game cannot forge tickets or results for any other.

## Before the first deploy

- Create the D1 database (`wrangler d1 create boardgames`) and put its id in `hub/wrangler.jsonc`.
- Set `PARTY_SECRET` on the hub, and on each enrolled game set its derived key (print it with `node -e "import('./shared/party/server.js').then(async (m) => console.log(await m.gameKey(process.argv[1], process.argv[2])))" <master> <game-id>`): `wrangler secret put PARTY_SECRET`.
- For Google sign-in, create an OAuth client (type Web application) in Google Cloud, add `https://<hub host>/api/auth/google/callback` as a redirect URI, and set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on the hub. Without them the Google button stays hidden.
- Deploy the hub first, since game deploys need the `boardgames` service to exist.

## Game settings and the setup screen

A game with any settings opens on **its own setup screen**. The lobby's Start opens the table there, and the table's host
chooses the settings and presses the game's own Start. Every player at the table sees every setting and its value; only
the host changes them (non-hosts see the controls disabled, never hidden). A game with no settings starts by itself.

**Declare.** A game lists its settings in `<game>/party.json`:

```json
{
  "options": [
    { "key": "traders", "label": "Traders expansion", "type": "toggle", "default": false, "help": "Adds Trader tiles." },
    { "key": "map", "label": "Map", "type": "choice", "default": "classic", "choices": [{ "value": "classic", "label": "Classic" }, { "value": "isles", "label": "Isles" }] }
  ],
  "cosmetics": [
    { "key": "color", "label": "Colour", "type": "choice", "unique": true, "choices": [{ "value": "red", "label": "Red", "swatch": "#d33" }] }
  ]
}
```

`node hub/scripts/game-options.mjs` copies the file into `hub/public/games.json` and marks a game with any options or
cosmetics `"setup": true`; a hub test fails if they differ. The ticket then has `a: false` and `o` holds the defaults.
`seatRoom(ticket, { createRoom, join, addBot, configure })` seats the roster and the lobby's bots and calls
`configure(state, ticket.o, ticket.r)`, which must not throw at a small table: people may still arrive.

**Latecomers.** While the table is on its setup screen, anyone who joins the lobby gets a ticket too, and the table seats
them with `seatLate(record, ticket, { join, open })` until it is full or has begun. `open(state)` is true while the table
shows its setup screen (`inSetup`, "phase is lobby", by default). Call `trackResult(record, result, { join, open })` after
every change: besides results, it tells the hub when the table is "open", "full" (a trial `join` on a copy fails) or
has "begun", so the hub knows whom to send and turns new lobby joins away while a setup table is full.

**Bots.** Lobby bots arrive as `ticket.b` (count) and `ticket.bl` (level). They sit at the setup screen like everyone
else and play once the host's own Start runs.
