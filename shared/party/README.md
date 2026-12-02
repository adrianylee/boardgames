# Party lobbies

The hub (`hub/`, Worker `boardgames`) owns accounts, lobbies and stats. Each game keeps its own Worker, rules, theme and deploy. A game joins the lobbies through the small contract in this folder, so a broken game deploy breaks only that game.

## How a game is played from a lobby

1. The host picks a game and presses Start. The `Party` Durable Object records a match in D1 and signs one ticket per player with that game's key. A ticket holds the match id, a four-letter room code, the roster, the player's seat, the game's default settings and `a` (autostart).
2. The lobby page loads the game in an iframe at `<game origin>/?ticket=…`. `party-embed.js` posts the ticket to `/api/party/seat`. The game Worker checks the signature, builds the room from the roster the first time (the lobby host is the table host) and returns a normal seat token. The game client then resumes that seat as it always has.
3. A game with no settings starts by itself: once everyone on the roster has the table open, `autoStart` presses the game's own Start. A game with settings opens on its own setup screen, where the host presses its Start (see "Game settings and the setup screen").
4. When `result(state)` turns non-null, the game Worker sends a signed report to the hub through its `PLATFORM` service binding, and retries until the hub has it. A "play again" inside the game sends another report with the next `seq`.
5. The hub turns the report into stats rows (`hub/src/stats.js`) unless the match is closed. A match closes when the host brings everyone back to the lobby or the lobby closes, so abandoned games never count.

## Add a game to the hub

The steps from a new game folder to a game people can start from a lobby. `hub/test/enrolled.test.js` checks every piece, and each failure says how to fix it.

1. **Make the folder.** A top-level folder with its own `wrangler.jsonc`, a page at `public/index.html` (or `index.html`) and a `<meta name="theme-color">`, which becomes the colour of the hub's banner over the game. Most games copy the house room template (`no-thanks/` is a good start: `src/engine.js` holds the rules, `src/worker.js` the room).
2. **Write `result(state)`.** Export it from `src/engine.js`, with a test. It returns `null` while a game runs and the report below when it ends.
3. **Declare settings, if any.** List them in `<game>/party.json` (see "Game settings and the setup screen"). A game with settings opens on its own setup screen.
4. **Run the enroll script.** From the repository root:
   ```sh
   node shared/party/enroll.mjs <folder> --name "My Game" --kind "Card game" --players "2–5" --time "30 min" --blurb "One sentence."
   ```
   It copies `embed.js` to `public/party-embed.js`, adds the `PLATFORM` binding to `wrangler.jsonc`, and appends the game's card to the end of `hub/public/games.json` with its settings and theme colour. On the house template it also patches `src/worker.js`: the seat route, seating from the ticket, latecomers, `autoStart` and `trackResult(record, result, { join })`. Rerunning it changes nothing. It prints what is left, which is the next three steps.
5. **Wire what the script can't.** Replace the page's main script tag with the embed tag the script printed, and set `data-seat` to where the client keeps its seat (see "The embed tag"). A game with settings passes `configure` to `seatRoom` to apply the ticket's defaults. A game with its own worker wires the same pieces by hand, as `no-thanks/src/worker.js` does: `/api/party/seat`, `seatRoom`, `seatLate`, `autoStart` (games with no settings), `trackResult(record, result, { join })` and `flushResults`.
6. **Finish the card.** Check the new entry at the end of `hub/public/games.json` (the shelf keeps that order, so new games go last). Add `"bots": true` if the game seats bots (see "Bots"), and make its cover with `/hubimage`.
7. **Check it.** From `hub/`: `npm test`, then `node scripts/dev.mjs <folder>` and, in another terminal, `node scripts/e2e-games.mjs <folder>` (add `--bots 2` for a bot game). Then play one game to the end from a local lobby and check that it reaches the game's leaderboard.
8. **Deploy.** Merge to `main`. The deploy workflow ships the new folder. After its first deploy, run `node scripts/set-game-keys.mjs <folder>` from `hub/` (it needs `hub/.env.production`) to give the Worker its key.

## The result shape

```js
{ kind: "versus", mode: null, sides: [{ players: [seatId], place: 1 }, ...] }   // place 1 wins; ties share a place
{ kind: "coop", mode: null, players: [seatId], success: true, reached: 9, goal: 8, of: 12 }
{ kind: "solo", mode, players: [seatId], seconds }                              // timed run
{ kind: "solo", mode, players: [seatId], score }                                // scored run
```

A versus report may add `scores: { [seatId]: number }`, each player's final money or points. The game's `score` setting in `games.json` says how boards show it: `max` for best money, `min` for lowest score, `sum` for a running total such as Cactus lifetime points, which players can reset.

`mode` names a variant (`null` is the standard game). A game lists the modes that get their own leaderboard as `boards` in `games.json`, and any other mode folds into its main board. A seat that is not on the lobby roster is a bot. A versus game counts for a player only if a person sits on another side, and a co-op game counts when at least two people played. A completed solo run counts as a win.

## Extra stats (optional)

A game can show its own numbers under its rankings, as Dice Mogul 2 shows coins stolen, coins earned, buildings built and fastest win.

1. Declare them on the game's card in `hub/public/games.json`:
   ```json
   "stats": [{ "key": "stolen", "label": "Coins stolen", "agg": "sum" }, { "key": "fastestWin", "label": "Fastest win", "agg": "min", "format": "duration" }]
   ```
   `agg` is how a player's games add up: `sum`, `max`, `min` or `avg`. `format: "duration"` shows whole seconds as minutes and seconds.
2. Add `stats: { [seatId]: { stolen: 7, fastestWin: 754 } }` to the object `result()` returns. Leave out a key that doesn't apply to a player (Dice Mogul 2 gives a game time only to the winner).

The numbers travel in the result report. The hub keeps only declared keys, only for accounts whose game counted, and ignores retries.

## The embed tag

```html
<script src="/party-embed.js" data-app="/app.js" data-game="azul" data-seat="local:azul-seat-{code}" data-room-param data-status="#roundTag, #bagTag"></script>
```

- `data-app` is the game's own script, loaded after the seat is stored. Add `data-module` if it is an ES module. Vite-built games register `shared/party/vite-plugin.mjs` so the tag survives the build.
- `data-game` is the game's id in `hub/public/games.json`.
- `data-seat` says where the client keeps its seat. `local:<key>` and `session-token:<key>` store the token, `local-json:<key>` and `session:<key>` store the seat JSON, and `{code}` is the room code.
- `data-room-param` sets `?room=` for a client that reads it.
- `data-status` lists elements whose text becomes chips in the hub's banner.
- `data-hide` lists the game's own invite links and room codes outside its top bar, since the lobby owns inviting.
- `data-bar="none"` keeps a top bar that shows game information visible (Voidwake's renown track). List only its invite and leave controls in `data-hide`.

A second page of a game (Shadows in the Forest's `/board/`, The Gang's `practice.html`) loads its script through the same tag with no `data-seat`. It gets the hub-only redirect and nothing else.

After any change to `embed.js`, run `node shared/party/copy-embed.mjs`. It refreshes every game's copy and gives each embed tag its `data-game`. Every game redeploys afterwards, since each one changed.

## Settings in the hub's menu

The hub's banner has one Settings menu for every game, and the hub draws each game's settings itself. A game marks which controls are settings with plain attributes, so its own page works as before.

| Attribute | On | Meaning |
| --- | --- | --- |
| `data-party-setting="<label>"` | a control | The control is a setting, shown under this label. |
| `data-party-group="Sound\|Music\|Theme\|Game"` | the same control | The menu heading. Without it the label decides (sound, music and theme words), and anything else goes under Game. |
| `data-party-option="<label>"` | a choice's buttons or radios | Names one option. Without it every button and radio inside the marked element is an option, named by its `aria-label` or text. |
| `data-party-invert` | a switch | The control is on when the setting is off (a Mute button), so the menu shows "Sound" the right way round. |
| `data-party-skip` | a bar button | Keeps the button out of the banner. Use it on a button that only opens settings the page has already marked. |

What the hub draws depends on the element:

| Element | Drawn as | A change from the hub |
| --- | --- | --- |
| checkbox, `role="switch"`, or a button with `aria-pressed` | switch | clicks it, only if its state differs |
| `<input type="range">` | slider, read as a share of its range | sets `value`, then fires `input` and `change` |
| `<select>` | choice | sets `value`, then fires `input` and `change` |
| any other element (a group of buttons or radios) | choice; the picked option is the one that is `checked` or has `aria-pressed`, `aria-checked` or `aria-selected` true | clicks that option |
| any other button | button showing its own text as the value ("Animation speed", "2x") | clicks it |

Rules for a game:

- **The control must exist while its dialog is closed.** Mark the real control inside the dialog when the dialog's markup is in the page from the start (Porkerface, Last Call, Coup). When the game builds its dialog only on opening, keep a hidden copy that calls the same handlers (`#hubSettings` in Ra and Sea Salt & Paper, the hidden `SettingsFields` in Quacks).
- **A switch needs its state in the DOM.** The hub can't read a sound button whose state is only a class or its text, so set `aria-pressed` where the game updates the button.
- **Fill in values at startup,** not only when the dialog opens. The hub asks for the settings again each time its menu opens, which catches a slider set from script.
- **Personal settings only:** sound, music, volume, theme, animation, hints. Rules the host sets stay on the game's own setup screen.
- A game that marks nothing still has its top-bar buttons mirrored by label. Once a page marks any setting, the hub leaves out a bar button labelled Settings, Options or Preferences.

The frame publishes `{ type: "bar", items, status }` to the hub, each item `{ i, label, group, kind, value, min, max, step, options, disabled }` with `kind` one of `toggle`, `range`, `choice` or `action`. Mirrored bar buttons follow the marked settings and carry no `group`. The hub answers `{ type: "set", i, label, value }` for a setting, `{ type: "click", i, label }` for a button and `{ type: "sync" }` when its menu opens. `hub/test/embed.test.js` runs the real script through each of these.

## Game settings and the setup screen

A game with any settings opens on its own setup screen. The lobby's Start opens the table there, and the table's host chooses the settings and presses the game's own Start. Every player at the table sees every setting and its value. Only the host changes them, and other players see the controls disabled, never hidden. A game with no settings starts by itself.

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

`node hub/scripts/game-options.mjs` checks the file, copies it into `hub/public/games.json` and marks a game with any options or cosmetics `"setup": true`. A hub test fails if the two differ. The ticket then has `a: false`, `o` holds each option's default, and each roster entry's `c` holds that seat's default picks (a unique pick goes to the seats in order). `seatRoom(ticket, { createRoom, join, addBot, configure })` seats the roster and the lobby's bots and calls `configure(state, ticket.o, ticket.r)`, which must not throw at a small table, since people may still arrive.

**Latecomers.** While the table is on its setup screen, anyone who joins the lobby gets a ticket too, and the table seats them with `seatLate(record, ticket, { join, open })` until it is full or has begun. `open(state)` is true while the table shows its setup screen (by default `inSetup`, which checks for the phase `"lobby"`). Call `trackResult(record, result, { join, open })` after every change. Besides results, it tells the hub when the table is "open", "full" (a trial `join` on a copy fails) or has "begun", so the hub knows whom to send. People who join the lobby while the table is full or running wait in the lobby as spectators and play the next game.

## Bots

Lobby bots arrive as `ticket.b` (count) and `ticket.bl` (level). `seatRoom` seats them with the game's `addBot`. They sit at the setup screen like everyone else and play once the host's Start runs.

For a game on the house room template, `shared/party/bots.js` gives Normal and Hard bots. The engine exports `botMoves(state, id, level, rng)`: the moves that seat could make now, best first, reading only what that seat could see. `node shared/party/wire-bots.mjs <worker file>` adds the room loop, and `node shared/party/bot-sim.mjs <engine> [players] [games]` plays whole games with bots in every seat, fails on a stall, and reports how often Hard beats Normal.

## Hub only

The hub is the only way to play. If the page is not inside an iframe and the host is not `localhost` or `127.0.0.1`, `party-embed.js` sends it to `https://boardgames.beancryptomogul.workers.dev/#game/<data-game>` and never loads the game. Local development and the hub's iframe are untouched. The game Workers keep running, since the hub's iframes load from them.

The game Workers enforce the same rule. A game Worker serves standalone create or join (a table or seat without a lobby ticket) only for local development, when `localRequest(req)` from `server.js` says the request came to `localhost`, `127.0.0.1` or `[::1]`. Everywhere else those routes answer 403 `{ error: "Play this game from the hub lobby." }`, and players are seated only through `/api/party/seat`. Resume, sockets for seats that already exist, and internal routes stay open.

## Local development

From `hub/`, after `npm ci`: `node scripts/dev.mjs <game> [<game> ...]` starts the hub on :8787 and each named game on its own port, connected through wrangler's dev registry. Name the games: with no names it starts every lobby game at once. It writes the hub's `PARTY_SECRET` and each game's derived key into their `.dev.vars`, and applies the D1 migrations to the local database. Then:

- `node scripts/e2e-games.mjs [<game> ...]` runs a real lobby through each running game: seating, its single Start, latecomers at a setup screen. `--bots 2` checks that a bot game seats the lobby's bots.
- `node scripts/e2e-local.mjs` (with `the-mind` and `azul` running) plays The Mind to the end and checks the result reaches the leaderboard, a rename reaches the lobby and leaderboard, and the lobby moves on to Azul.
- `node scripts/e2e-friends.mjs` (with `node scripts/dev.mjs none`, the hub alone) checks adding a friend, presence and invites.

The e2e scripts sign in with the `TEST_HOST=<username>:<password>` line in `hub/.dev.vars`.

## Keys

The hub holds the master `PARTY_SECRET`. Each game holds only `gameKey(master, gameId)` from `shared/party/server.js`, so a leak from one game can't forge tickets or results for any other. `node scripts/set-game-keys.mjs [<game> ...]` from `hub/` sets the hub's secret and each named game's key from `hub/.env.production`. A game whose Worker isn't deployed yet is skipped.
