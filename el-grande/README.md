# El Grande

El Grande for 3 to 5 players in the browser, in the 3D "Reino en Relieve" look. A Cloudflare Worker serves the site, and one Durable Object per room holds the authoritative game. Bots can fill any seat, and a bot can cover a player who drops out.

## Layout

- `src/engine.js`, `src/base-pack.js`, `src/content.js` and `src/bots.js` are the headless rules engine, the Spain board and 45-card deck, and the legal-move bot. See [ENGINE.md](ENGINE.md).
- `src/room.js` is the table around the engine: seats, host settings (seat count, short game, merged stacks for 3 players), bot turns, the chronicle events and the per-seat frames. It is plain functions over JSON, so it is tested without the platform.
- `src/worker.js` is the Worker and the `Room` Durable Object: create, join and resume by token, the WebSocket, bot pacing and room expiry.
- `public/` is the client. `app.js` runs the landing page, lobby and table HUD, `scene.js` draws the three.js map and `audio.js` makes the music and sounds.

Each client receives only `getPlayerView` for its own seat, its own legal commands and the last 40 chronicle events. The one private event field, a recovered Power value, is stripped for everyone else.

## Run

Use Node 22 or newer.

```sh
cd el-grande
npm install
npm run dev        # wrangler dev on http://127.0.0.1:8941
```

Open the page, create a room, set the seat count, fill the empty seats with bots and start. Share `/?room=CODE` to invite people.

## Test

```sh
npm test           # engine, card and room tests (node --test)
npm run check      # syntax check of the worker and client modules
npm run e2e        # needs `npm run dev` running: full 3, 4 and 5 seat games over WebSocket
```

`JOIN=ABCD PLAYERS=2 npm run e2e` seats socket players at a table opened in a browser and plays them until the game ends.

## Deploy

```sh
npm run deploy     # wrangler deploy, the worker is named el-grande
```

## Read

- [Core rules](CORE_RULES.md) explains setup, play, scoring, and source references.
- [Engine API and capabilities](ENGINE.md) defines the implemented mechanics and unsupported options.
- [Verification record](VERIFICATION.md) records the tested artifact and source checks.
- [Source notes](SOURCE_NOTES.md) records missing components and unresolved interpretations.
- [Theme interface](THEME_INTERFACE.md) explains the display overlay contract.
- `data/deck-spec.md` is the authoritative action deck.

Not affiliated with Hans im Glück. Made using AI assistance. Please support the original creators and buy the game at [hans-im-glueck.de](https://www.hans-im-glueck.de/).
