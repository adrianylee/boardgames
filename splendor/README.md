# Splendor & Spirits

An online version of Splendor for 2 to 4 players, themed as a cocktail bar. Gems are bottles of spirit, development cards are drinks with real recipes, and nobles are patrons. It runs at https://splendor-spirits.beancryptomogul.workers.dev.

Create a room, share the `/?room=CODE` invite link, and the host starts the game. A seat survives a reload or a dropped connection. After last call, the host can pour another round with the same seats.

## Layout

- `src/engine.js`, `src/content.js` and `data/cards.json` are the headless rules engine and its 90 source-checked cards. See [ENGINE.md](ENGINE.md), [CORE_RULES.md](CORE_RULES.md) and [VERIFICATION.md](VERIFICATION.md).
- `data/nobles-full.json` is the ten-patron pack used for standard setup. Four requirements are read from the supplied rulebook (`status: source-visible`). Six are recalled from a physical copy and not yet checked against a source (`status: recalled-unverified`).
- `src/room.js` is the table around the engine: lobby seats, host-only start, kick and leave, moves, rematch, and each seat's view. Player ids never leave the server, and a seat receives card definitions only for cards it can see, so a blind reserve stays secret.
- `src/worker.js` is the Cloudflare Worker and the `Room` Durable Object (one per room code) in the house pattern: seat tokens, WebSockets, chat, nudge and congratulations.
- `public/` is the client: the Gilded Bar table from `prototypes/drinks`, with recipes on hover, token return and patron dialogs, a score track, and confetti on the end screen. It draws on a fixed 1280x800 stage scaled to the window.
- `prototypes/drinks` is the single-player prototype the table came from, including the art generators (`build-art.mjs`, `drinks.src.mjs`).

## Run and test

Use Node 22 or newer. Nothing is installed in this folder.

```sh
npm test          # engine rules, plus the real Room object driven through its socket handler
npx wrangler dev --port 8991
npm run e2e       # socket bots play 2, 3 and 4 player games against wrangler dev
PLAYWRIGHT=/path/to/node_modules/playwright npm run browser        # three browser seats play a game by clicking
PLAYWRIGHT=/path/to/node_modules/playwright node test/layouts.mjs  # 2 and 4 seats at 1440x900 and 1280x720
```

On Windows, run `wrangler dev` from a copy of this folder on a local drive. It cannot watch files over a `\\wsl.localhost` path.

`JOIN=ABCD npm run e2e` seats bots at a room a browser opened and plays them until the game ends.

## Known limits

The engine has no pass. A player with no legal move (no bottles to take, three reserved drinks, nothing affordable) would stall the game. This is rare and not handled.
